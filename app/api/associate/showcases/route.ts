import { randomUUID } from "node:crypto"
import { ObjectId } from "mongodb"
import QRCode from "qrcode"
import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { connectToDatabase, getDatabase } from "@/lib/mongodb"
import { ensureAgentSubscriptionIndexes, SUBSCRIPTION_COLLECTIONS } from "@/lib/agent-subscriptions"

export const dynamic = "force-dynamic"
export const revalidate = 0

const isVisibleListing = (listing: Record<string, any>) =>
  ["approved", undefined, null].includes(listing.review_status) &&
  ["available", "active", undefined].includes(listing.status) &&
  ["available", undefined, null].includes(listing.availability_status) &&
  listing.is_published !== false && listing.published !== false && listing.is_active !== false

export async function GET() {
  const user = await getCurrentUser()
  if (!user || user.user_type !== "associate") return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const db = await getDatabase()
    const agentId = user._id
    const [subscription, records] = await Promise.all([
      db.collection(SUBSCRIPTION_COLLECTIONS.subscriptions).findOne({ agent_id: agentId }, { sort: { created_at: -1 } }),
      db.collection("digital_showcases").find({ agent_id: agentId }).sort({ created_at: -1 }).toArray(),
    ])
    const granted = Number(subscription?.showcase_credits_granted || 0)
    const used = Number(subscription?.showcase_credits_used || 0)
    const now = Date.now()
    const validSubscription = subscription?.status === "active" && (!subscription.starts_at || new Date(subscription.starts_at).getTime() <= now) && (!subscription.expires_at || new Date(subscription.expires_at).getTime() > now)
    return NextResponse.json({
      credits: { granted, used, available: validSubscription ? Math.max(0, granted - used) : 0, enabled: validSubscription && subscription?.showcase_enabled === true },
      showcases: records.map((record) => ({
        id: record._id.toString(), listingId: record.listing_id.toString(), slug: record.slug,
        status: record.status, createdAt: record.created_at,
      })),
    })
  } catch (error) {
    console.error("[showcases] Failed to load associate showcases:", error)
    return NextResponse.json({ error: "Could not load showcases." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user || user.user_type !== "associate") return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  let listingIdText = ""
  try {
    const body = await request.json()
    listingIdText = typeof body?.listingId === "string" ? body.listingId : ""
    if (!ObjectId.isValid(listingIdText)) return NextResponse.json({ error: "Select a valid property listing." }, { status: 400 })

    const db = await getDatabase()
    await ensureAgentSubscriptionIndexes(db)
    const { client: mongoClient } = await connectToDatabase()
    const listingId = new ObjectId(listingIdText)
    const agentId = user._id
    const session = mongoClient.startSession()
    let created: { slug: string; existing?: boolean } | null = null

    try {
      created = await session.withTransaction(async (): Promise<{ slug: string; existing?: boolean }> => {
        const [listing, account] = await Promise.all([
          db.collection("listings").findOne({
            _id: listingId,
            associate: { $in: [agentId, agentId.toHexString()] },
          }, { session }),
          db.collection("users").findOne({ _id: agentId, user_type: "associate", account_status: { $in: ["active", null] } }, { session, projection: { _id: 1 } }),
        ])
        if (!account) throw new Error("ASSOCIATE_INACTIVE")
        if (!listing || !isVisibleListing(listing)) throw new Error("LISTING_INELIGIBLE")

        const prior = await db.collection("digital_showcases").findOne({ listing_id: listingId }, { session })
        if (prior) {
          if (prior.agent_id.toString() !== agentId.toString()) throw new Error("SHOWCASE_CONFLICT")
          return { slug: prior.slug, existing: true }
        }

        const now = new Date()
        const subscription = await db.collection(SUBSCRIPTION_COLLECTIONS.subscriptions).findOne({
          agent_id: agentId,
          status: "active",
          showcase_enabled: true,
          $and: [
            { $or: [{ starts_at: { $exists: false } }, { starts_at: { $lte: now } }] },
            { $or: [{ expires_at: null }, { expires_at: { $exists: false } }, { expires_at: { $gt: now } }] },
          ],
        }, { session, sort: { created_at: -1 } })
        if (!subscription) throw new Error("SHOWCASE_ENTITLEMENT_REQUIRED")
        const creditsGranted = Number(subscription.showcase_credits_granted || 0)
        const creditsUsed = Number(subscription.showcase_credits_used || 0)
        if (creditsUsed >= creditsGranted) throw new Error("NO_SHOWCASE_CREDITS")
        const settings = await db.collection("showcase_site_settings").findOne({ key: "digital-showcase" }, { session })
        const permittedTemplates = Array.isArray(settings?.permitted_templates) ? settings.permitted_templates : ["premium"]
        if (!permittedTemplates.includes("premium")) throw new Error("SHOWCASE_TEMPLATE_UNAVAILABLE")

        const slug = randomUUID().replaceAll("-", "")
        const url = `https://land2land.com/showcase/${slug}`
        const qrCode = await QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 480 })
        const showcaseResult = await db.collection("digital_showcases").insertOne({
          listing_id: listingId,
          agent_id: agentId,
          subscription_id: subscription._id,
          slug,
          template: "premium",
          qr_code_data_url: qrCode,
          status: "active",
          created_at: now,
          updated_at: now,
        }, { session })
        const debit = await db.collection(SUBSCRIPTION_COLLECTIONS.subscriptions).updateOne({
          _id: subscription._id,
          showcase_enabled: true,
          showcase_credits_used: creditsUsed,
          showcase_credits_granted: { $gt: creditsUsed },
        }, { $inc: { showcase_credits_used: 1 }, $set: { updated_at: now } }, { session })
        if (debit.modifiedCount !== 1) throw new Error("NO_SHOWCASE_CREDITS")

        await db.collection("showcase_credit_transactions").insertOne({
          agent_id: agentId,
          subscription_id: subscription._id,
          showcase_id: showcaseResult.insertedId,
          source: "showcase_creation",
          type: "debit",
          amount: 1,
          idempotency_key: `showcase-create:${listingId.toHexString()}`,
          created_at: now,
        }, { session })
        return { slug }
      })
    } finally {
      await session.endSession()
    }

    if (!created) return NextResponse.json({ error: "Could not create this showcase." }, { status: 500 })
    return NextResponse.json({ url: `https://land2land.com/showcase/${created.slug}`, existing: created.existing === true }, { status: created.existing ? 200 : 201 })
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && Number((error as { code?: unknown }).code) === 11000 && ObjectId.isValid(listingIdText)) {
      const db = await getDatabase()
      const existing = await db.collection("digital_showcases").findOne({ listing_id: new ObjectId(listingIdText), agent_id: user._id })
      if (existing) return NextResponse.json({ url: `https://land2land.com/showcase/${existing.slug}`, existing: true }, { status: 200 })
    }
    const code = error instanceof Error ? error.message : ""
    const response = code === "LISTING_INELIGIBLE" ? [400, "Only your approved, published, active listings can be showcased."]
      : code === "ASSOCIATE_INACTIVE" ? [403, "Your associate account must be active to create a showcase."]
      : code === "SHOWCASE_ENTITLEMENT_REQUIRED" ? [403, "An active subscription with showcase benefits is required."]
      : code === "SHOWCASE_TEMPLATE_UNAVAILABLE" ? [403, "Digital Property Showcases are temporarily unavailable. Contact an administrator."]
      : code === "NO_SHOWCASE_CREDITS" ? [409, "No showcase credits are available."]
      : code === "SHOWCASE_CONFLICT" ? [409, "This listing already has a showcase."]
      : [500, "Could not create showcase."]
    if (response[0] === 500) console.error("[showcases] Creation failed:", error)
    return NextResponse.json({ error: response[1] }, { status: response[0] as number })
  }
}
