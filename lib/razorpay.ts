import { createHmac, timingSafeEqual } from "node:crypto"
import Razorpay from "razorpay"

type RazorpayMode = "test" | "live"

function getRazorpayMode(): RazorpayMode | null {
  const configuredMode = process.env.RAZORPAY_MODE?.trim().toLowerCase()
  if (configuredMode === "test" || configuredMode === "live") return configuredMode
  if (configuredMode) return null

  if (process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
    return "test"
  }
  return "live"
}

export function getRazorpayCredentials() {
  const mode = getRazorpayMode()
  if (!mode) return null

  const keyId = (mode === "test" ? process.env.RAZORPAY_KEY_ID_2 : process.env.RAZORPAY_KEY_ID)?.trim()
  const keySecret = (mode === "test" ? process.env.RAZORPAY_KEY_SECRET_2 : process.env.RAZORPAY_KEY_SECRET)?.trim()
  const expectedPrefix = mode === "test" ? "rzp_test_" : "rzp_live_"
  if (!keyId || !keySecret || !keyId.startsWith(expectedPrefix)) return null
  return { keyId, keySecret }
}

export function getRazorpayWebhookSecret() {
  const mode = getRazorpayMode()
  if (!mode) return undefined
  const secret = (mode === "test" ? process.env.RAZORPAY_WEBHOOK_SECRET_2 : process.env.RAZORPAY_WEBHOOK_SECRET)?.trim()
  return secret || undefined
}

function getRazorpayClient() {
  const credentials = getRazorpayCredentials()
  if (!credentials) throw new Error("Razorpay credentials are not configured.")
  return new Razorpay({ key_id: credentials.keyId, key_secret: credentials.keySecret })
}

export async function createRazorpayOrder(input: {
  amountPaise: number
  currency: string
  receipt: string
  notes: Record<string, string>
}) {
  const result = await getRazorpayClient().orders.create({
    amount: input.amountPaise,
    currency: input.currency,
    receipt: input.receipt,
    notes: input.notes,
  })
  if (!result.id || result.amount !== input.amountPaise || result.currency !== input.currency) {
    throw new Error("Razorpay could not create the order.")
  }
  return result
}

export async function getRazorpayPayment(paymentId: string) {
  const result = await getRazorpayClient().payments.fetch(paymentId)
  if (!result.id || !result.order_id) throw new Error("Razorpay payment could not be verified.")
  return result
}

function safeHexHmac(secret: string | undefined, message: string, signature: string) {
  if (!secret || !/^[a-f\d]{64}$/i.test(signature)) return false
  const expected = createHmac("sha256", secret).update(message).digest()
  const received = Buffer.from(signature, "hex")
  return received.length === expected.length && timingSafeEqual(received, expected)
}

export function verifyRazorpayCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  const credentials = getRazorpayCredentials()
  return safeHexHmac(credentials?.keySecret, `${orderId}|${paymentId}`, signature)
}

export function verifyRazorpayWebhookSignature(rawBody: string, signature: string) {
  return safeHexHmac(getRazorpayWebhookSecret(), rawBody, signature)
}
