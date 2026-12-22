import type { Normalized, RefundRejected, WebhookIgnored, WebhookRequest } from "@openmers/core"
import type { StripeArgs } from "./args"
import { fromStripeAmount } from "./money"
import { isRejected, RESERVATION_KEY } from "./normalize"

/** Same window as Stripe's own libraries: an older signed body is a replay. */
const TOLERANCE_SECONDS = 300

const encoder = new TextEncoder()

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) return null
  return Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16))
}

/**
 * `Stripe-Signature: t=<seconds>,v1=<hex>[,v1=<hex>]`: HMAC-SHA256 of `<t>.<raw body>`. Several `v1`
 * entries appear while a secret is rolled; one match is enough. `subtle.verify` is constant time.
 * https://docs.stripe.com/webhooks#verify-manually
 */
export async function verifySignature(
  secret: string,
  header: string | null,
  body: string,
  now: number,
): Promise<boolean> {
  const entries = (header ?? "").split(",").map((entry) => entry.trim().split("=", 2))
  const time = entries.find(([name]) => name === "t")?.[1] ?? ""
  if (!/^\d+$/.test(time)) return false
  if (Math.abs(now / 1000 - Number(time)) > TOLERANCE_SECONDS) return false
  const algorithm = { name: "HMAC", hash: "SHA-256" }
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), algorithm, false, [
    "verify",
  ])
  const signed = encoder.encode(`${time}.${body}`)
  for (const [name, value] of entries) {
    const signature = name === "v1" ? fromHex(value ?? "") : null
    if (signature && (await crypto.subtle.verify("HMAC", key, signature, signed))) return true
  }
  return false
}

type StripeEvent = { id: string; type: string; data: { object: Record<string, unknown> } }

const SESSION_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
])

const REFUND_EVENTS = new Set(["refund.failed", "refund.updated", "charge.refund.updated"])

/** A refund carries no metadata of ours; core finds it by its payment intent or drops it. */
function rejectedRefund(refund: Record<string, unknown>): RefundRejected | WebhookIgnored {
  const { id, payment_intent: reference, amount, status } = refund
  if (!isRejected(status) || typeof id !== "string" || typeof reference !== "string") {
    return { kind: "ignored" }
  }
  const currency = String(refund.currency).toUpperCase()
  return {
    kind: "refundFailed",
    reference,
    providerRefundId: id,
    amount: fromStripeAmount(Number(amount), currency),
    currency,
  }
}

/**
 * An authentic event is only a nudge: its `reference` makes core re-read the truth with
 * `fetchStatus`. Events of other integrations on the same account, and types that change nothing
 * here, are `ignored` so Stripe does not keep retrying them. A rejected refund is final and passed on.
 */
export async function verifyStripeWebhook(
  args: Pick<StripeArgs, "webhookSecret">,
  request: WebhookRequest,
  now: number,
): Promise<Normalized | RefundRejected | WebhookIgnored | null> {
  const header = request.headers.get("stripe-signature")
  if (!(await verifySignature(args.webhookSecret, header, request.body, now))) return null
  const event = JSON.parse(request.body) as StripeEvent
  const object = event.data.object
  if (REFUND_EVENTS.has(event.type)) return rejectedRefund(object)
  const reservation = (object.metadata as Record<string, string> | null)?.[RESERVATION_KEY]
  if (!reservation) return { kind: "ignored" }
  // a charge carries a copy of its payment intent's metadata
  const reference = SESSION_EVENTS.has(event.type)
    ? object.id
    : event.type === "charge.refunded"
      ? object.payment_intent
      : null
  if (typeof reference !== "string") return { kind: "ignored" }
  return { kind: "pending", eventId: event.id, reservationPublicId: reservation, reference }
}
