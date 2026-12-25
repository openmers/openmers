import type { Address, Zone } from "../../tax/types"
import { BUILT_IN_CALCULATORS } from "../calculators"
import { withinLimits } from "../eligibility/limits"
import { pickupEligible, type StockAt } from "../eligibility/pickup"
import { zoneEligible } from "../eligibility/zone"
import { applyRules } from "../rules/applyRules"
import type { DeliveryRule } from "../rules/schema"
import type { CalculatorDef, Parcel, ShipLine, ShippingMethod } from "../types"

export type ShippingOption = {
  methodId: number
  publicId: string
  name: string
  description?: string | null
  amount: number
  taxCategoryId: number
  pickupLocationId: number | null
  /** A delivery rule gave it another name. */
  renamed?: true
}

export type QuoteInput = {
  methods: readonly ShippingMethod[]
  channelId: number
  lines: readonly ShipLine[]
  address: Address | null
  zones: readonly Zone[]
  /** Channel default shipping zone id; only used while there is no address (direct id match). */
  fallbackZoneId?: number | null
  subtotal: number
  /** Grams of box and filling added to what is weighed. */
  packageWeight?: number
  stockAt: StockAt
  /** The shop's rules, and what they look at besides the address. */
  rules?: readonly DeliveryRule[]
  collections?: ReadonlySet<string>
  /** Whether `subtotal` is in the channel's default currency; absent means it is. */
  ownCurrency?: boolean
  calculators?: ReadonlyMap<string, CalculatorDef<never>>
}

export type Quote = { needsShipping: boolean; parcel: Parcel; options: ShippingOption[] }

/** Sum of unit value × quantity; `null` if any item is unknown. */
function total(lines: readonly ShipLine[], unit: (l: ShipLine) => number | null): number | null {
  let sum = 0
  for (const l of lines) {
    const value = unit(l)
    if (value === null) return null
    sum += value * l.quantity
  }
  if (!Number.isSafeInteger(sum)) throw new Error("shipping total is too large")
  return sum
}

const volume = (l: ShipLine) =>
  l.length === null || l.width === null || l.height === null ? null : l.length * l.width * l.height

/**
 * Shipping options (10-kargo §1, pure, no queries). Only physical items are weighed (in a mixed
 * cart digital items do not count toward shipping); with no physical item no shipping is needed. Of the
 * channel-linked methods, those eligible by zone (warehouse stock for store pickup) and whose calculator returns
 * a result, sorted by fee, then changed by the shop's rules. While the cart has no address, a zoned method is matched only against
 * `fallbackZoneId` (the channel's default shipping zone) by id. Its own limits (`withinLimits`) come on top. A method with the checker of an app or a non-built-in calculator
 * (live rate app) is not offered here; the hook port is separate work.
 */
export function quoteShipping(input: QuoteInput): Quote {
  const physical = input.lines.filter((l) => l.physical)
  const weight = total(physical, (l) => l.weight)
  const parcel: Parcel = {
    weightGrams: weight === null ? null : weight + (input.packageWeight ?? 0),
    volumeMm3: total(physical, volume),
    subtotal: input.subtotal,
  }
  if (physical.length === 0) return { needsShipping: false, parcel, options: [] }

  const calculators = input.calculators ?? BUILT_IN_CALCULATORS
  const options: ShippingOption[] = []
  for (const m of input.methods) {
    if (!m.channelIds.includes(input.channelId)) continue
    if (!withinLimits(m, input.address, input.subtotal)) continue
    const located =
      m.pickupLocationId === null
        ? zoneEligible(m, input.address, input.zones, input.fallbackZoneId ?? null)
        : pickupEligible(m, physical, input.stockAt)
    if (!located) continue
    const calc = calculators.get(m.calculatorCode)
    const args = calc?.args.safeParse(m.calculatorArgs)
    if (!calc || !args?.success) continue
    const result = calc.calculate(args.data, parcel)
    if (!result.ok) continue
    options.push({
      methodId: m.id,
      publicId: m.publicId,
      name: m.name,
      description: m.description,
      amount: result.amount,
      taxCategoryId: m.taxCategoryId,
      pickupLocationId: m.pickupLocationId,
    })
  }
  options.sort((a, b) => a.amount - b.amount || a.methodId - b.methodId)
  const cart = {
    address: input.address,
    subtotal: input.ownCurrency === false ? null : input.subtotal,
    collections: input.collections ?? new Set<string>(),
  }
  return { needsShipping: true, parcel, options: applyRules(options, input.rules ?? [], cart) }
}
