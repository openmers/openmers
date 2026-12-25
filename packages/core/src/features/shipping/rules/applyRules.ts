import type { Address } from "../../tax/types"
import { postalCodeMatches } from "../eligibility/limits"
import type { ShippingOption } from "../quote/quoteShipping"
import type { DeliveryRule } from "./schema"

export type RuleCart = {
  address: Address | null
  /** `null` in another currency than the channel's own: a rule about an amount never holds there. */
  subtotal: number | null
  /** Public ids of the collections of everything in the cart. */
  collections: ReadonlySet<string>
}

function holds({ when }: DeliveryRule, { address, subtotal, collections }: RuleCart): boolean {
  if (when.countries?.length && !when.countries.includes(address?.country.toUpperCase() ?? "")) {
    return false
  }
  if (when.postalCodes?.length && !postalCodeMatches(when.postalCodes, address?.postalCode ?? "")) {
    return false
  }
  if (when.minOrder !== undefined || when.maxOrder !== undefined) {
    if (subtotal === null || subtotal < (when.minOrder ?? 0)) return false
    if (subtotal > (when.maxOrder ?? Number.POSITIVE_INFINITY)) return false
  }
  return !when.collections?.length || when.collections.some((id) => collections.has(id))
}

/** Hides, renames and moves the offered methods, one rule after the other (pure). */
export function applyRules(
  offered: readonly ShippingOption[],
  rules: readonly DeliveryRule[],
  cart: RuleCart,
): ShippingOption[] {
  let options = [...offered]
  for (const rule of rules) {
    if (!rule.enabled || !holds(rule, cart)) continue
    const named = (option: ShippingOption) => rule.methods.includes(option.publicId)
    const rest = options.filter((option) => !named(option))
    const { title } = rule
    if (rule.action === "hide") options = rest
    else if (rule.action === "first") options = [...options.filter(named), ...rest]
    else if (rule.action === "last") options = [...rest, ...options.filter(named)]
    else if (title) {
      options = options.map((option) =>
        named(option) ? { ...option, name: title, renamed: true } : option,
      )
    }
  }
  return options
}
