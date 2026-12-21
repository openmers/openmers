import { PaymentError } from "@openmers/core"

/**
 * Stripe's own minor units (https://docs.stripe.com/currencies#zero-decimal). They differ from the
 * ISO exponents stored amounts use for a few currencies: ISK and UGX have no decimals here but are
 * sent to Stripe as two-decimal amounts.
 */
const ZERO_DECIMAL = new Set(
  "BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF".split(" "),
)
const THREE_DECIMAL = new Set("BHD JOD KWD OMR TND".split(" "))

function stripeExponent(currency: string): number {
  if (ZERO_DECIMAL.has(currency)) return 0
  return THREE_DECIMAL.has(currency) ? 3 : 2
}

/** Exponent of stored amounts, read exactly as core `formatPrice` reads it. */
function storedExponent(currency: string): number {
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency })
  return format.resolvedOptions().maximumFractionDigits ?? 2
}

function shift(amount: number, digits: number): number {
  const factor = 10 ** Math.abs(digits)
  const result = digits < 0 ? amount / factor : amount * factor
  if (!Number.isSafeInteger(result)) {
    throw new PaymentError("INVALID_INPUT", "Stripe: amount cannot be expressed in this currency")
  }
  return result
}

/** Stored minor units → the integer Stripe expects; refuses an amount it would have to round. */
export function toStripeAmount(amount: number, currency: string): number {
  const code = currency.toUpperCase()
  const result = shift(amount, stripeExponent(code) - storedExponent(code))
  // Stripe only takes three-decimal amounts that end in 0
  if (THREE_DECIMAL.has(code) && result % 10 !== 0) {
    throw new PaymentError("INVALID_INPUT", `Stripe: ${code} amounts must end in 0`)
  }
  return result
}

/** An amount Stripe reported → stored minor units. */
export function fromStripeAmount(amount: number, currency: string): number {
  const code = currency.toUpperCase()
  return shift(amount, storedExponent(code) - stripeExponent(code))
}
