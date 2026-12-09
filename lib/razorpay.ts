import { createHmac, timingSafeEqual } from "node:crypto"

const RAZORPAY_API = "https://api.razorpay.com/v1"

export function getRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim()
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim()
  if (!keyId || !keySecret) return null
  return { keyId, keySecret }
}

function authorizationHeader(keyId: string, keySecret: string) {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`
}

export async function createRazorpayOrder(input: {
  amountPaise: number
  currency: string
  receipt: string
  notes: Record<string, string>
}) {
  const credentials = getRazorpayCredentials()
  if (!credentials) throw new Error("Razorpay credentials are not configured.")

  const response = await fetch(`${RAZORPAY_API}/orders`, {
    method: "POST",
    headers: {
      Authorization: authorizationHeader(credentials.keyId, credentials.keySecret),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: input.amountPaise,
      currency: input.currency,
      receipt: input.receipt,
      notes: input.notes,
    }),
    cache: "no-store",
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result?.id || result.amount !== input.amountPaise || result.currency !== input.currency) {
    throw new Error("Razorpay could not create the order.")
  }
  return result as { id: string; amount: number; currency: string; status: string }
}

export async function getRazorpayPayment(paymentId: string) {
  const credentials = getRazorpayCredentials()
  if (!credentials) throw new Error("Razorpay credentials are not configured.")
  const response = await fetch(`${RAZORPAY_API}/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: authorizationHeader(credentials.keyId, credentials.keySecret) },
    cache: "no-store",
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result?.id) throw new Error("Razorpay payment could not be verified.")
  return result as { id: string; order_id: string; amount: number; currency: string; status: string }
}

export function verifyRazorpayCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  const credentials = getRazorpayCredentials()
  if (!credentials || !/^[a-f\d]{64}$/i.test(signature)) return false
  const expected = createHmac("sha256", credentials.keySecret).update(`${orderId}|${paymentId}`).digest()
  const received = Buffer.from(signature, "hex")
  return received.length === expected.length && timingSafeEqual(received, expected)
}
