import { m } from "../paraglide/messages.js"

export type QuantityRule = { min: number; step: number }

/** "Order 6 or more, in steps of 3." */
export const quantityRuleText = ({ min, step }: QuantityRule) =>
  step > 1 ? m.order_or_more_in_steps_of({ min, step }) : m.order_or_more({ min })

export const keepsQuantityRule = (quantity: number, rule: QuantityRule) =>
  quantity >= rule.min && quantity % rule.step === 0
