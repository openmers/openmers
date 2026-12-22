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
  latest_charge?: Charge | string | null
}

type Charge = {
  amount_refunded: number
  refunds?: { data: { amount: number; status: string | null }[]; has_more: boolean } | null
}

export const isRejected = (status: unknown) => status === "failed" || status === "canceled"

/**
 * Stripe does not say whether `amount_refunded` falls again when the bank rejects a refund, so the
 * refunds themselves are added up.
 * shortcut: past the ten refunds of the first page the charge's own total is used.
 */
function refundedOf(charge: Charge): number {
  const { refunds } = charge
  if (!refunds || refunds.has_more) return charge.amount_refunded
  return refunds.data.reduce((sum, r) => (isRejected(r.status) ? sum : sum + r.amount), 0)
}

export type CheckoutSession = {
  id: string
  url?: string | null
  status?: "open" | "complete" | "expired" | null
  metadata?: Metadata
  payment_intent?: PaymentIntent | string | null
}

/** Reads a payment intent fetched with `latest_charge.refunds` expanded. */
export function normalizeIntent(intent: PaymentIntent): Normalized {
  const base = {
    eventId: `stripe:${intent.id}:${intent.status}`,
    reservationPublicId: intent.metadata?.[RESERVATION_KEY] ?? "",
    reference: intent.id,
  }
  const currency = intent.currency.toUpperCase()
  const charge = typeof intent.latest_charge === "object" ? intent.latest_charge : null
  const refunded = charge ? refundedOf(charge) : 0
  if (refunded > 0) {
    return {
      kind: "refundSync",
      eventId: `${base.eventId}:refunded:${refunded}`,
      reference: intent.id,
      refundedAmount: fromStripeAmount(refunded, currency),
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

/** Reads a checkout session fetched with `payment_intent.latest_charge.refunds` expanded. */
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
