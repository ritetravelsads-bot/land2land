import { randomUUID } from "node:crypto"
import { ObjectId } from "mongodb"
import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { connectToDatabase } from "@/lib/mongodb"
import { ensureAgentSubscriptionIndexes } from "@/lib/agent-subscriptions"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET() {
  const admin = await getCurrentUser()
  if (!admin || admin.user_type !== "admin") return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    const { db } = await connectToDatabase()
    await ensureAgentSubscriptionIndexes(db)
    const records = await db.collection("digital_showcases").aggregate([
      { $sort: { created_at: -1 } },
      { $lookup: { from: "users", localField: "agent_id", foreignField: "_id", as: "owner" } },
      { $unwind: { path: "$owner", preserveNullAndEmptyArrays: true } },
      { $lookup: { from: "listings", localField: "listing_id", foreignField: "_id", as: "listing" } },
      { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
      { $project: { slug: 1, status: 1, created_at: 1, agent_id: 1, listing_id: 1, subscription_id: 1, "owner.username": 1, "owner.email": 1, "listing.property_name": 1 } },
    ]).toArray()
    const [transactions, settings, associates] = await Promise.all([
      db.collection("showcase_credit_transactions").find({}).sort({ created_at: -1 }).limit(100).toArray(),
      db.collection("showcase_site_settings").findOne({ key: "digital-showcase" }),
      db.collection("agent_subscriptions").aggregate([
        { $match: { status: "active", $and: [{ $or: [{ starts_at: { $exists: false } }, { starts_at: { $lte: new Date() } }] }, { $or: [{ expires_at: null }, { expires_at: { $exists: false } }, { expires_at: { $gt: new Date() } }] }] } },
        { $sort: { created_at: -1 } },
        { $group: { _id: "$agent_id", subscription: { $first: "$$ROOT" } } },
        { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "owner" } },
        { $unwind: { path: "$owner", preserveNullAndEmptyArrays: false } },
        { $project: { agent_id: "$_id", subscription_id: "$subscription._id", plan_name: "$subscription.plan_name", granted: "$subscription.showcase_credits_granted", used: "$subscription.showcase_credits_used", owner_name: "$owner.username", email: "$owner.email" } },
      ]).toArray(),
    ])
    return NextResponse.json({ showcases: records.map((row) => ({ ...row, _id: row._id.toString(), agent_id: row.agent_id?.toString(), listing_id: row.listing_id?.toString(), subscription_id: row.subscription_id?.toString() })), associates: associates.map((row) => ({ ...row, agent_id: row.agent_id.toString(), subscription_id: row.subscription_id.toString() })), transactions: transactions.map((row) => ({ ...row, _id: row._id.toString(), agent_id: row.agent_id?.toString(), subscription_id: row.subscription_id?.toString(), showcase_id: row.showcase_id?.toString() })), settings: { brandName: settings?.brand_name || "Land2Land", permittedTemplates: Array.isArray(settings?.permitted_templates) ? settings.permitted_templates : ["premium"] } })
  } catch (error) {
    console.error("[admin/showcases] Failed to load data:", error)
    return NextResponse.json({ error: "Could not load showcase administration." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const admin = await getCurrentUser()
  if (!admin || admin.user_type !== "admin") return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    const body = await request.json()
    const action = body?.action
    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : ""
    if (!reason) return NextResponse.json({ error: "An audit reason is required." }, { status: 400 })
    const { client, db } = await connectToDatabase()
    await ensureAgentSubscriptionIndexes(db)
    const session = client.startSession()
    try {
      await session.withTransaction(async () => {
        const now = new Date()
        if (action === "configure") {
          const brandName = typeof body.brandName === "string" ? body.brandName.trim() : ""
          const permittedTemplates = body.permittedTemplates
          if (!brandName || brandName.length > 80) throw new Error("INVALID_BRAND")
          if (!Array.isArray(permittedTemplates) || permittedTemplates.some((template: unknown) => template !== "premium")) throw new Error("INVALID_TEMPLATE")
          const collection = db.collection("showcase_site_settings")
          const before = await collection.findOne({ key: "digital-showcase" }, { session })
          const after = { brand_name: brandName, permitted_templates: permittedTemplates }
          await collection.updateOne({ key: "digital-showcase" }, { $set: { ...after, key: "digital-showcase", updated_by: admin._id, updated_at: now } }, { upsert: true, session })
          await db.collection("admin_activity_logs").insertOne({ actor_id: admin._id, entity_type: "showcase", entity_id: "digital-showcase", action: "showcase_settings_updated", note: reason, before: before ? { brand_name: before.brand_name || "Land2Land", permitted_templates: before.permitted_templates || ["premium"] } : { brand_name: "Land2Land", permitted_templates: ["premium"] }, after, created_at: now }, { session })
          return
        }
        if (action === "suspend" || action === "reactivate") {
          if (typeof body.showcaseId !== "string" || !ObjectId.isValid(body.showcaseId)) throw new Error("INVALID_SHOWCASE")
          const id = new ObjectId(body.showcaseId)
          const record = await db.collection("digital_showcases").findOne({ _id: id }, { session })
          if (!record) throw new Error("SHOWCASE_NOT_FOUND")
          await db.collection("digital_showcases").updateOne({ _id: id }, { $set: { status: action === "suspend" ? "suspended" : "active", updated_at: now, admin_updated_by: admin._id, admin_reason: reason } }, { session })
          await db.collection("admin_activity_logs").insertOne({ actor_id: admin._id, agent_id: record.agent_id, entity_type: "listing", entity_id: record.listing_id.toString(), action: `showcase_${action}`, note: reason, before: { status: record.status }, after: { status: action === "suspend" ? "suspended" : "active" }, created_at: now }, { session })
          return
        }
        if (action !== "grant" && action !== "deduct") throw new Error("INVALID_ACTION")
        if (typeof body.associateId !== "string" || !ObjectId.isValid(body.associateId)) throw new Error("INVALID_ASSOCIATE")
        const amount = Number(body.amount)
        if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000) throw new Error("INVALID_AMOUNT")
        const agentId = new ObjectId(body.associateId)
        const subscription = await db.collection("agent_subscriptions").findOne({ agent_id: agentId, status: "active", $and: [{ $or: [{ starts_at: { $exists: false } }, { starts_at: { $lte: now } }] }, { $or: [{ expires_at: null }, { expires_at: { $exists: false } }, { expires_at: { $gt: now } }] }] }, { session, sort: { created_at: -1 } })
        if (!subscription) throw new Error("SUBSCRIPTION_NOT_FOUND")
        const granted = Number(subscription.showcase_credits_granted || 0)
        const used = Number(subscription.showcase_credits_used || 0)
        if (action === "deduct" && granted - amount < used) throw new Error("INSUFFICIENT_BALANCE")
        const nextGranted = action === "grant" ? granted + amount : granted - amount
        await db.collection("agent_subscriptions").updateOne({ _id: subscription._id }, { $set: { showcase_credits_granted: nextGranted, ...(action === "grant" ? { showcase_enabled: true } : {}), updated_at: now } }, { session })
        await db.collection("showcase_credit_transactions").insertOne({ agent_id: agentId, subscription_id: subscription._id, showcase_id: null, source: "admin_adjustment", type: action, amount, reason, actor_id: admin._id, idempotency_key: `admin-showcase:${randomUUID()}`, created_at: now }, { session })
        await db.collection("admin_activity_logs").insertOne({ actor_id: admin._id, agent_id: agentId, entity_type: "subscription_plan", entity_id: subscription._id.toString(), action: `showcase_credit_${action}`, note: reason, before: { granted, used }, after: { granted: nextGranted, used }, created_at: now }, { session })
      })
    } finally {
      await session.endSession()
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    const status = message === "SHOWCASE_NOT_FOUND" || message === "SUBSCRIPTION_NOT_FOUND" ? 404 : message.startsWith("INVALID") ? 400 : message === "INSUFFICIENT_BALANCE" ? 409 : 500
    if (status === 500) console.error("[admin/showcases] Update failed:", error)
    const messages: Record<string, string> = { INVALID_SHOWCASE: "Invalid showcase.", SHOWCASE_NOT_FOUND: "Showcase not found.", INVALID_ASSOCIATE: "Invalid associate.", INVALID_AMOUNT: "Amount must be a whole number from 1 to 10,000.", INVALID_ACTION: "Invalid administrative action.", INVALID_BRAND: "Brand name must contain 1–80 characters.", INVALID_TEMPLATE: "Choose from the supported premium template.", SUBSCRIPTION_NOT_FOUND: "Associate subscription not found.", INSUFFICIENT_BALANCE: "Cannot deduct credits already consumed." }
    return NextResponse.json({ error: messages[message] || "Could not update showcase." }, { status })
  }
}
