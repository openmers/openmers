import type { PaymentMethod } from "./paymentMethods"

/** What paying this way adds to the order, in minor units of the channel's default currency. */
export function paymentFee(method: Pick<PaymentMethod, "handler" | "args">): number {
  return method.handler.fee?.(method.args) ?? 0
}

/** Amounts are never converted, so a method with a fee is only offered in the currency of the fee. */
export function offeredIn<M extends Pick<PaymentMethod, "handler" | "args">>(
  methods: readonly M[],
  cart: { currency: string; defaultCurrency?: string },
): M[] {
  const own = !cart.defaultCurrency || cart.currency === cart.defaultCurrency
  return methods.filter((method) => own || paymentFee(method) === 0)
}
