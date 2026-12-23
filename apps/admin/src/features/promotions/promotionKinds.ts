import type { PromotionFormValues } from "./promotionsForm"
import { ACTION_DEFS, CONDITION_DEFS, emptyRule, findDef, type RuleForm } from "./promotionsRules"

/** The forms a promotion can be edited in; `custom` shows its rules as they are stored. */
export type PromotionKind = "products" | "buyXGetY" | "order" | "shipping" | "custom"

export const PROMOTION_KINDS: { kind: PromotionKind; title: string; description: string }[] = [
  {
    kind: "products",
    title: "Amount off products",
    description: "A percentage or an amount off chosen products or collections.",
  },
  {
    kind: "buyXGetY",
    title: "Buy X get Y",
    description: "Buying some products makes others free or cheaper.",
  },
  {
    kind: "order",
    title: "Amount off order",
    description: "A percentage or an amount off everything in the cart.",
  },
  {
    kind: "shipping",
    title: "Free shipping",
    description: "Free or cheaper shipping, everywhere or to chosen countries.",
  },
  {
    kind: "custom",
    title: "Custom rules",
    description: "Put your own conditions and savings together.",
  },
]

export const isPromotionKind = (value: unknown): value is PromotionKind =>
  PROMOTION_KINDS.some(({ kind }) => kind === value)

/** Who can get it: at most one of these conditions. */
export const AUDIENCE = ["customerGroup", "customers", "company", "firstOrder"]
/** What has to be in the cart: at most one of these. */
export const MINIMUM = ["minAmount", "containsProducts"]
export const FILTERS = ["productIds", "collectionIds", "variantIds"]

const filled = (rule: RuleForm, name: string) => Boolean(rule.args[name])

function newRule(code: string): RuleForm[] {
  const def = findDef([...ACTION_DEFS, ...CONDITION_DEFS], code)
  return def ? [emptyRule(def)] : []
}

/** The rules a new promotion of this kind starts with. */
export function startActions(kind: PromotionKind): RuleForm[] {
  if (kind === "custom") return []
  if (kind === "shipping") {
    return newRule("shippingPercent").map((rule) => ({
      ...rule,
      args: { ...rule.args, bp: "10000" },
    }))
  }
  return newRule(kind === "buyXGetY" ? "buyXGetY" : "linePercent")
}

function actionKind([action, second]: RuleForm[]): PromotionKind {
  if (!action || second) return "custom"
  if (action.code === "buyXGetY") return "buyXGetY"
  if (action.code === "shippingPercent") return "shipping"
  if (action.code === "orderAmount") return "order"
  const chosen = FILTERS.some((name) => filled(action, name))
  if (action.code === "linePercent") return chosen ? "products" : "order"
  // an amount off each unit of every product has no form of its own
  return action.code === "lineAmount" && chosen ? "products" : "custom"
}

/** The form that shows everything the stored rules say, else `custom`. */
export function kindOf(values: PromotionFormValues): PromotionKind {
  const kind = actionKind(values.actions)
  const count = (codes: string[]) =>
    values.conditions.filter(({ code }) => codes.includes(code)).length
  const known = [...AUDIENCE, ...(kind === "buyXGetY" ? [] : MINIMUM)]
  if (kind === "shipping") known.push("shipsTo")
  const fits =
    count(known) === values.conditions.length &&
    count(AUDIENCE) <= 1 &&
    count(MINIMUM) <= 1 &&
    count(["shipsTo"]) <= 1 &&
    !values.conditions.some(
      (rule) =>
        rule.code === "containsProducts" &&
        (FILTERS.some((name) => filled(rule, name)) || !filled(rule, "minQuantity")),
    )
  return fits ? kind : "custom"
}

/** Puts one rule of `codes` in the list, in place of the one there; no code takes it out. */
export function chooseRule(rules: RuleForm[], codes: string[], code: string | null): RuleForm[] {
  const next = code ? newRule(code) : []
  const at = rules.findIndex((rule) => codes.includes(rule.code))
  if (at === -1) return [...rules, ...next]
  return rules.flatMap((rule, index) => (index === at ? next : rule))
}

/** What the form of this kind needs and the rules themselves do not. */
export function kindErrors(kind: PromotionKind, values: PromotionFormValues) {
  const errors: Partial<Record<"actions" | "conditions", string>> = {}
  const [action] = values.actions
  const has = (...names: string[]) => action && names.some((name) => filled(action, name))
  if (kind === "products" && !has(...FILTERS)) {
    errors.actions = "Choose at least one product or collection."
  }
  if (kind === "buyXGetY") {
    if (!has("buyQuantity", "buyAmount")) errors.actions = "Enter what the customer has to buy."
    else if (!has("buyProductIds", "buyVariantIds", "buyCollectionIds"))
      errors.actions = "Choose the products the customer has to buy."
    else if (!has("getProductIds", "getVariantIds", "getCollectionIds"))
      errors.actions = "Choose the products the customer gets."
    else if (!has("bp", "amount")) errors.actions = "Enter what the customer saves."
  }
  const minimum = values.conditions.find(({ code }) => code === "containsProducts")
  if (kind !== "custom" && minimum && !filled(minimum, "minQuantity")) {
    errors.conditions = "Enter the minimum quantity."
  }
  return errors
}
