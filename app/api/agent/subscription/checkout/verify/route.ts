import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { getDatabase } from "@/lib/mongodb"
import { assignAgentPlan, ensureAgentSubscriptionIndexes, SUBSCRIPTION_COLLECTIONS } from "@/lib/agent-subscriptions"
import { getRazorpayPayment, getRazorpayCredentials, verifyRazorpayCheckoutSignature } from "@/lib/razorpay"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user || user.user_type !== "associate") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  if (!getRazorpayCredentials()) {
    return NextResponse.json({ error: "Online payments are not configured yet." }, { status: 503 })
  }

  try {
    const body = await request.json()
    const orderId = typeof body?.razorpay_order_id === "string" ? body.razorpay_order_id : ""
    const providerPaymentId = typeof body?.razorpay_payment_id === "string" ? body.razorpay_payment_id : ""
    const signature = typeof body?.razorpay_signature === "string" ? body.razorpay_signature : ""
    if (!/^order_[A-Za-z0-9]+$/.test(orderId) || !/^pay_[A-Za-z0-9]+$/.test(providerPaymentId) || !signature) {
      return NextResponse.json({ error: "Payment details are invalid." }, { status: 400 })
    }
    if (!verifyRazorpayCheckoutSignature(orderId, providerPaymentId, signature)) {
      return NextResponse.json({ error: "Payment signature could not be verified." }, { status: 400 })
    }

    const db = await getDatabase()
    await ensureAgentSubscriptionIndexes(db)
    const paymentRecord = await db.collection(SUBSCRIPTION_COLLECTIONS.payments).findOne({
      agent_id: user._id,
      provider: "razorpay",
      provider_order_id: orderId,
    })
    if (!paymentRecord) return NextResponse.json({ error: "Payment order was not found for this associate." }, { status: 404 })
    if (paymentRecord.status === "paid" && paymentRecord.subscription_id) {
      return NextResponse.json({ success: true, alreadyProcessed: true })
    }
    if (paymentRecord.status !== "pending") {
      return NextResponse.json({ error: "This payment order is no longer payable." }, { status: 409 })
    }

    const payment = await getRazorpayPayment(providerPaymentId)
    if (
      payment.id !== providerPaymentId ||
      payment.order_id !== orderId ||
      payment.status !== "captured" ||
      payment.amount !== paymentRecord.amount_paise ||
      payment.currency !== paymentRecord.currency
    ) {
      return NextResponse.json({ error: "The captured payment does not match this plan order." }, { status: 400 })
    }

    await assignAgentPlan({
      agentId: user._id.toHexString(),
      planCode: paymentRecord.plan_code,
      actorId: user._id,
      note: `Paid Razorpay order ${orderId}`,
      paymentId: paymentRecord._id.toHexString(),
      providerReference: providerPaymentId,
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    const status = typeof (error as { status?: unknown })?.status === "number"
      ? Number((error as { status: number }).status)
      : 500
    if (status >= 500) console.error("[agent/subscription/checkout/verify] Payment verification failed:", error)
    return NextResponse.json({ error: status >= 500 ? "Could not verify payment. Contact support before trying to pay again." : (error as Error).message }, { status })
  }
}
