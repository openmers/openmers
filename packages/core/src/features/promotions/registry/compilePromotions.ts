import type { promotions } from "@openmers/db"
import { BUILT_IN_ACTIONS } from "../operations/actions"
import { BUILT_IN_CONDITIONS } from "../operations/conditions"
import {
  type ActionDef,
  type CompiledPromotion,
  type ConditionDef,
  DISCOUNT_CLASSES,
  type DiscountClass,
} from "../types"

export type PromotionRow = typeof promotions.$inferSelect
export type PromotionChannelLink = { promotionId: number; channelId: number }

export type CompiledPromotions = {
  /** Channel → enabled promotions, in the order of `byPriority`. */
  byChannel: Map<number, CompiledPromotion[]>
  /** Promotions that failed to compile (unknown code, invalid argument); not applied. */
  invalid: { id: number; reason: string }[]
}

type Rule = { code: string; args: Record<string, unknown> }

function compileRules<D extends ConditionDef<never> | ActionDef<never>>(
  rules: readonly Rule[],
  defs: ReadonlyMap<string, D>,
): { def: D; args: never }[] {
  return rules.map((rule) => {
    const def = defs.get(rule.code)
    if (!def) throw new Error(`unknown operation: ${rule.code}`)
    const parsed = def.args.safeParse(rule.args ?? {})
    if (!parsed.success) throw new Error(`${rule.code}: ${parsed.error.message}`)
    return { def, args: parsed.data }
  })
}

/**
 * Compiles enabled promotions per channel (08-promosyon §2): arguments are validated once,
 * condition/action functions are bound into closures. Channel links are `promotion_channels`; an unlinked
 * promotion runs on no channel. Those with `enabled = false` are skipped.
 */
export function compilePromotions(
  rows: readonly PromotionRow[],
  links: readonly PromotionChannelLink[],
  opts: {
    conditions?: ReadonlyMap<string, ConditionDef<never>>
    actions?: ReadonlyMap<string, ActionDef<never>>
  } = {},
): CompiledPromotions {
  const channelsOf = new Map<number, Set<number>>()
  for (const l of links) {
    const set = channelsOf.get(l.promotionId) ?? new Set<number>()
    set.add(l.channelId)
    channelsOf.set(l.promotionId, set)
  }
  const byChannel = new Map<number, CompiledPromotion[]>()
  const invalid: CompiledPromotions["invalid"] = []
  for (const row of rows) {
    if (!row.enabled) continue
    let compiled: CompiledPromotion
    try {
      const conds = compileRules(row.conditions, opts.conditions ?? BUILT_IN_CONDITIONS)
      const acts = compileRules(row.actions, opts.actions ?? BUILT_IN_ACTIONS)
      compiled = {
        id: row.id,
        publicId: row.publicId,
        name: row.name,
        priority: row.priority,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        couponCode: row.couponCode,
        uniqueCodes: row.uniqueCodes,
        usageLimit: row.usageLimit,
        perCustomerLimit: row.perCustomerLimit,
        used: row.used,
        stackable: row.stackable,
        classes: discountClasses(row.actions),
        combinesWith: row.combinesWith,
        applyToContract: row.applyToContract,
        channelIds: channelsOf.get(row.id) ?? new Set(),
        conditions: conds.map(
          ({ def, args }) =>
            (view) =>
              def.check(args, view),
        ),
        actions: acts.map(
          ({ def, args }) =>
            (state) =>
              def.run(args, state),
        ),
        fixedAmount:
          conds.some(({ def }) => def.fixedAmount === true) ||
          acts.some(({ def, args }) =>
            typeof def.fixedAmount === "function"
              ? def.fixedAmount(args)
              : def.fixedAmount === true,
          ),
        requires: [...new Set(conds.flatMap(({ def }) => def.requires ?? []))],
      }
    } catch (error) {
      invalid.push({ id: row.id, reason: error instanceof Error ? error.message : String(error) })
      continue
    }
    for (const channelId of compiled.channelIds) {
      const list = byChannel.get(channelId) ?? []
      list.push(compiled)
      byChannel.set(channelId, list)
    }
  }
  for (const list of byChannel.values()) list.sort(byPriority)
  return { byChannel, invalid }
}

const LINE_FILTERS = ["productIds", "variantIds", "collectionIds"]

/** Products, order or shipping; a percentage off every product is a discount on the order. */
export function discountClasses(actions: readonly Rule[]): DiscountClass[] {
  const classOf = ({ code, args }: Rule): DiscountClass => {
    if (code === "shippingPercent") return "shipping"
    if (code === "orderAmount") return "order"
    const whole = code === "linePercent" && !LINE_FILTERS.some((name) => args?.[name])
    return whole ? "order" : "product"
  }
  return [...new Set(actions.map(classOf))]
}

const classRank = (p: CompiledPromotion) =>
  Math.min(...p.classes.map((one) => DISCOUNT_CLASSES.indexOf(one)))

/** Higher priority first; then products, the order and shipping, and the older one first. */
export function byPriority(a: CompiledPromotion, b: CompiledPromotion): number {
  return b.priority - a.priority || classRank(a) - classRank(b) || a.id - b.id
}
