type Json = Record<string, unknown>
type Rules = { code: string; args: Json }[]
/** Called with every amount an argument set holds; what it returns takes its place. */
export type Change = (amount: number) => number

/** The keys of `keys` that hold a number go through `change`; everything else stays. */
function keysOf(args: Json, keys: readonly string[], change: Change): Json {
  const next = { ...args }
  for (const key of keys) {
    const value = next[key]
    if (typeof value === "number") next[key] = change(value)
  }
  return next
}

/** Arguments of a built-in shipping calculator, for one currency. */
export function shippingAmounts(args: Json, change: Change): Json {
  return tiersOf(
    keysOf(args, ["amount", "threshold", "fallbackAmount"], change),
    ["amount"],
    change,
  )
}

/** The same for every step in `tiers`, where there are any. */
function tiersOf(args: Json, keys: readonly string[], change: Change): Json {
  if (!Array.isArray(args.tiers)) return args
  return { ...args, tiers: args.tiers.map((tier: Json) => keysOf(tier, keys, change)) }
}

/** The least order amount in the arguments of an eligibility checker. */
export const checkerAmounts = (args: Json, change: Change) => keysOf(args, ["minOrder"], change)

/** The fee a payment method adds. */
export const paymentAmounts = (args: Json, change: Change) => keysOf(args, ["fee"], change)

const PROMOTION_KEYS: Readonly<Record<string, readonly string[]>> = {
  minAmount: ["amount"],
  lineAmount: ["amount"],
  orderAmount: ["amount"],
  shippingPercent: ["maxFee"],
  buyXGetY: ["buyAmount", "amount"],
  productSet: ["amount", "price"],
}

/** Conditions or actions of a promotion. */
export const promotionAmounts = (rules: Rules, change: Change): Rules =>
  rules.map((rule) => ({
    ...rule,
    args: tiersOf(
      keysOf(rule.args, PROMOTION_KEYS[rule.code] ?? [], change),
      ["amount", "price"],
      change,
    ),
  }))

/** Settings of a sales tool: of a reward, only the amount it uses. */
export function offerAmounts(config: Json, change: Change): Json {
  const at = config.basis === "amount" ? ["at"] : []
  const own = config.reward === "amount" ? ["amount"] : []
  const steps = (key: "tiers" | "items" | "prizes" | "steps") =>
    Array.isArray(config[key])
      ? {
          [key]: config[key].map((step: Json) => {
            const used = String(step.reward ?? step.discount)
            const own = ["amount", "price"].filter((name) => name === used)
            return keysOf(step, [...own, ...at], change)
          }),
        }
      : {}
  return {
    ...keysOf(config, [...at, ...own, "minAmount"], change),
    ...steps("tiers"),
    ...steps("items"),
    ...steps("prizes"),
    ...steps("steps"),
  }
}

/** Price conditions of a collection that fills itself; they are kept as text. */
export const collectionAmounts = (filters: Rules, change: Change): Rules =>
  filters.map((filter) => {
    const { conditions } = filter.args
    if (!Array.isArray(conditions)) return filter
    const next = conditions.map((condition: Json) =>
      condition.field === "price"
        ? { ...condition, value: String(change(Number(condition.value))) }
        : condition,
    )
    return { ...filter, args: { ...filter.args, conditions: next } }
  })

/** Delivery rules in the shipping options. */
export const deliveryRuleAmounts = <T extends { when: { minOrder?: number; maxOrder?: number } }>(
  rule: T,
  change: Change,
): T => ({ ...rule, when: keysOf(rule.when, ["minOrder", "maxOrder"], change) })
