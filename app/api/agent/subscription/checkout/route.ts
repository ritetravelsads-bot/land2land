import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { getDatabase } from "@/lib/mongodb"
import { ensureAgentSubscriptionIndexes, SUBSCRIPTION_COLLECTIONS } from "@/lib/agent-subscriptions"
import { createRazorpayOrder, getRazorpayCredentials } from "@/lib/razorpay"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user || user.user_type !== "associate") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const credentials = getRazorpayCredentials()
  if (!credentials) {
    return NextResponse.json({ error: "Online payments are not configured yet. Add the Razorpay keys to the server environment." }, { status: 503 })
  }

  try {
    const body = await request.json()
    const planCode = typeof body?.planCode === "string" ? body.planCode.trim() : ""
    if (!/^(starter|growth|pro|business|premium|enterprise|basic|standard)$/.test(planCode)) {
      return NextResponse.json({ error: "Choose a valid paid plan." }, { status: 400 })
    }

    const db = await getDatabase()
    await ensureAgentSubscriptionIndexes(db)
    const plan = await db.collection(SUBSCRIPTION_COLLECTIONS.plans).findOne({
      plan_code: planCode,
      status: "active",
      purchase_enabled: true,
    })
    if (!plan || !Number.isFinite(Number(plan.price_amount)) || Number(plan.price_amount) <= 0) {
      return NextResponse.json({ error: "This plan is not currently available for online purchase." }, { status: 400 })
    }

    const price = Number(plan.price_amount)
    const currency = typeof plan.currency === "string" ? plan.currency : "INR"
    const amountPaise = Math.round(price * 100)
    if (currency !== "INR" || !Number.isSafeInteger(amountPaise) || amountPaise < 100 || Math.abs(amountPaise / 100 - price) > 0.000001) {
      return NextResponse.json({ error: "The plan price or currency is invalid for payment." }, { status: 400 })
    }

    // provider_order_unique is a sparse unique index: sparse skips only missing fields, so stored nulls collide.
    // Clear legacy nulls and leave the field absent until Razorpay returns an order ID.
    await db.collection(SUBSCRIPTION_COLLECTIONS.payments).updateMany(
      { provider_order_id: { $type: "null" } },
      { $unset: { provider_order_id: "" } },
    )

    const now = new Date()
    const paymentInsert = await db.collection(SUBSCRIPTION_COLLECTIONS.payments).insertOne({
      agent_id: user._id,
      plan_id: plan._id,
      plan_code: plan.plan_code,
      plan_name: plan.name,
      amount: price,
      currency: plan.currency || "INR",
      amount_paise: amountPaise,
      provider: "razorpay",
      status: "pending",
      idempotency_key: randomUUID(),
      created_at: now,
      updated_at: now,
    })
    const receipt = `l2l_${paymentInsert.insertedId.toHexString()}`

    try {
      const order = await createRazorpayOrder({
        amountPaise,
        currency,
        receipt,
        notes: { associate_id: user._id.toHexString(), plan_code: planCode, payment_record_id: paymentInsert.insertedId.toHexString() },
      })
      await db.collection(SUBSCRIPTION_COLLECTIONS.payments).updateOne(
        { _id: paymentInsert.insertedId, agent_id: user._id, status: "pending" },
        { $set: { provider_order_id: order.id, provider_receipt: receipt, updated_at: new Date() } },
      )
      return NextResponse.json({
        keyId: credentials.keyId,
        order: { id: order.id, amount: order.amount, currency: order.currency },
        plan: { name: plan.name, description: plan.description || "Land2Land associate subscription" },
        prefill: { name: user.username || "", email: user.email || "", contact: user.phone_number || "" },
      })
    } catch (error) {
      await db.collection(SUBSCRIPTION_COLLECTIONS.payments).updateOne(
        { _id: paymentInsert.insertedId, status: "pending" },
        { $set: { status: "failed", failure_reason: "order_creation_failed", updated_at: new Date() } },
      )
      const providerError = error && typeof error === "object" ? error as {
        statusCode?: unknown
        code?: unknown
        error?: { code?: unknown } | null
      } : null
      const providerCode = providerError?.error?.code ?? providerError?.code
      console.error("[agent/subscription/checkout] Razorpay order creation failed.", {
        errorName: error instanceof Error ? error.name : "unknown",
        statusCode: typeof providerError?.statusCode === "number" ? providerError.statusCode : null,
        providerCode: typeof providerCode === "string" && /^[A-Z0-9_]{1,64}$/.test(providerCode) ? providerCode : null,
      })
      return NextResponse.json({ error: "Could not start payment. Please try again." }, { status: 502 })
    }
  } catch (error) {
    const failure = error && typeof error === "object" ? error as {
      code?: unknown
      statusCode?: unknown
    } : null
    const errorCode = failure?.code
    console.error("[agent/subscription/checkout] Failed to create payment order.", {
      errorName: error instanceof Error ? error.name : "unknown",
      errorCode: typeof errorCode === "number" || (typeof errorCode === "string" && /^[A-Z0-9_]{1,64}$/.test(errorCode)) ? errorCode : null,
      statusCode: typeof failure?.statusCode === "number" ? failure.statusCode : null,
    })
    return NextResponse.json({ error: "Could not start payment. Please try again." }, { status: 500 })
  }
}
