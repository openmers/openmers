import { type Normalized, PaymentError } from "@openmers/core"
import { fromStripeAmount } from "./money"

/** Metadata key on the session and the payment intent; its absence means "not our payment". */
export const RESERVATION_KEY = "openmers_reservation"

type Metadata = Record<string, string> | null

export type PaymentIntent = {
  id: string
  status: string
  amount: number
  currency: string
  metadata?: Metadata
  latest_charge?: { amount_refunded: number } | string | null
}

export type CheckoutSession = {
  id: string
  url?: string | null
  status?: "open" | "complete" | "expired" | null
  metadata?: Metadata
  payment_intent?: PaymentIntent | string | null
}

/** Reads a payment intent fetched with `latest_charge` expanded. */
export function normalizeIntent(intent: PaymentIntent): Normalized {
  const base = {
    eventId: `stripe:${intent.id}:${intent.status}`,
    reservationPublicId: intent.metadata?.[RESERVATION_KEY] ?? "",
    reference: intent.id,
  }
  const currency = intent.currency.toUpperCase()
  const charge = typeof intent.latest_charge === "object" ? intent.latest_charge : null
  // shortcut: a refund the bank rejects days later lowers this total again, which the ledger
  // ignores; handle `refund.failed` when merchants need to see it here and not only at Stripe
  if (charge && charge.amount_refunded > 0) {
    return {
      kind: "refundSync",
      eventId: `${base.eventId}:refunded:${charge.amount_refunded}`,
      reference: intent.id,
      refundedAmount: fromStripeAmount(charge.amount_refunded, currency),
      currency,
    }
  }
  if (intent.status === "succeeded" || intent.status === "requires_capture") {
    return {
      kind: "paid",
      ...base,
      amount: fromStripeAmount(intent.amount, currency),
      currency,
      captured: intent.status === "succeeded",
    }
  }
  if (intent.status === "canceled") return { kind: "release", ...base }
  return { kind: "pending", ...base }
}

/** Reads a checkout session fetched with `payment_intent.latest_charge` expanded. */
export function normalizeSession(session: CheckoutSession): Normalized {
  const reservationPublicId = session.metadata?.[RESERVATION_KEY] ?? ""
  const base = { eventId: `stripe:${session.id}:${session.status}`, reservationPublicId }
  if (session.status === "expired") return { kind: "release", ...base }
  const intent = session.payment_intent
  if (typeof intent === "string") {
    throw new PaymentError("UNKNOWN_EVENT", "Stripe: payment intent was not expanded")
  }
  // while the page is open a declined card can be tried again, so nothing is final yet
  if (session.status !== "complete" || !intent) return { kind: "pending", ...base }
  // a completed page cannot be paid again: a delayed method (bank debit) that failed is final
  if (intent.status === "requires_payment_method") {
    return { kind: "release", ...base, reference: intent.id }
  }
  return normalizeIntent(intent)
}
