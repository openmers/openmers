import { type Normalized, PaymentError } from "@openmers/core"
import type { IyzicoResponse } from "./http"
import { decimalToMinor } from "./money"

export type ItemTransaction = {
  paymentTransactionId?: string
  price?: string | number
  paidPrice?: string | number
  refundedPrice?: string | number
}

export type InitializeResponse = IyzicoResponse & {
  token?: string
  paymentPageUrl?: string
  checkoutFormContent?: string
  /** Seconds the checkout form token stays usable. */
  tokenExpireTime?: number
}

export type OperationResponse = IyzicoResponse & { refundHostReference?: string }

export type PaymentDetail = IyzicoResponse & {
  paymentId?: string
  paymentStatus?: string
  price?: string | number
  paidPrice?: string | number
  refundedPrice?: string | number
  currency?: string
  conversationId?: string
  /** Checkout form returns the merchant order id here; detail may omit conversationId. */
  basketId?: string
  itemTransactions?: ItemTransaction[]
}

export function providerFailure(response: IyzicoResponse): PaymentError {
  const code = response.errorCode ? `${response.errorCode}: ` : ""
  return new PaymentError(
    "UNKNOWN_EVENT",
    `iyzico: ${code}${response.errorMessage ?? "request failed"}`,
  )
}

function refundedMinor(detail: PaymentDetail, currency: string): number {
  if (detail.refundedPrice !== undefined) return decimalToMinor(detail.refundedPrice, currency)
  let total = 0
  for (const item of detail.itemTransactions ?? []) {
    if (item.refundedPrice !== undefined) total += decimalToMinor(item.refundedPrice, currency)
  }
  return total
}

/** Maps a `/payment/detail` or checkout-form result to the port's normalized state. */
export function normalizeDetail(detail: PaymentDetail, fallbackReference: string): Normalized {
  const reference = detail.paymentId ?? fallbackReference
  const currency = detail.currency ?? "TRY"
  const paymentStatus = detail.paymentStatus ?? ""
  const eventId = `iyzico:${reference}:${paymentStatus || "UNKNOWN"}`
  const reservationPublicId = detail.conversationId ?? detail.basketId ?? ""

  const refunded = refundedMinor(detail, currency)
  if (refunded > 0) {
    return { kind: "refundSync", eventId, reference, refundedAmount: refunded, currency }
  }
  if (paymentStatus === "SUCCESS") {
    // `price` is the merchant basket total; `paidPrice` adds any installment fee the buyer bears.
    const paid = detail.price ?? detail.paidPrice
    return {
      kind: "paid",
      eventId,
      reservationPublicId,
      reference,
      amount: paid === undefined ? 0 : decimalToMinor(paid, currency),
      currency,
      captured: true,
    }
  }
  // the shopper may retry on the same checkout form until its token expires
  if (paymentStatus === "FAILURE")
    return { kind: "release", eventId, reservationPublicId, reference, retryable: true }
  return { kind: "pending", eventId, reservationPublicId, reference }
}
