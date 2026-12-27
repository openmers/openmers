import {
  Gift,
  type LucideIcon,
  ShoppingCart,
  SlidersHorizontal,
  Tag,
  Truck,
} from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import type { PromotionFormValues } from "./promotionsForm"
import { ACTION_DEFS, CONDITION_DEFS, emptyRule, findDef, type RuleForm } from "./promotionsRules"
import { FILTERS, MINIMUM } from "./ruleGroups"

/** The forms a promotion can be edited in; `custom` shows its rules as they are stored. */
export type PromotionKind = "products" | "buyXGetY" | "order" | "shipping" | "custom"

export const PROMOTION_KINDS: {
  kind: PromotionKind
  icon: LucideIcon
  title: string
  description: string
}[] = [
  {
    kind: "products",
    icon: Tag,
    title: m.amount_off_products(),
    description: m.a_percentage_or_an_amount_off_chosen_products(),
  },
  {
    kind: "buyXGetY",
    icon: Gift,
    title: m.buy_x_get_y(),
    description: m.buying_some_products_makes_others_free_or_cheaper(),
  },
  {
    kind: "order",
    icon: ShoppingCart,
    title: m.amount_off_order(),
    description: m.a_percentage_or_an_amount_off_everything_in(),
  },
  {
    kind: "shipping",
    icon: Truck,
    title: m.free_shipping(),
    description: m.free_or_cheaper_shipping_everywhere_or_to_chosen(),
  },
  {
    kind: "custom",
    icon: SlidersHorizontal,
    title: m.custom_rules(),
    description: m.put_your_own_conditions_and_savings_together(),
  },
]

export const isPromotionKind = (value: unknown): value is PromotionKind =>
  PROMOTION_KINDS.some(({ kind }) => kind === value)

/** Who can get it: at most one of these conditions. */
export const AUDIENCE = ["customerGroup", "customers", "company", "firstOrder", "shipsTo"]
/** Free shipping asks for its countries on their own, next to who can use it. */
export const audienceOf = (kind: PromotionKind) =>
  AUDIENCE.filter((code) => kind !== "shipping" || code !== "shipsTo")

const filled = (rule: RuleForm, name: string) => Boolean(rule.args[name])
const filters = (rule: RuleForm | undefined) => FILTERS.map((name) => rule?.args[name] || "")
const isMinimum = ({ code }: RuleForm) => MINIMUM.includes(code)

/** The minimum of a discount on products counts the products it is for, or the whole cart. */
export function withMinimum(kind: PromotionKind, values: PromotionFormValues): PromotionFormValues {
  if (kind !== "products") return values
  const chosen = values.minimumOf === "chosen" ? filters(values.actions[0]) : FILTERS.map(() => "")
  const args = Object.fromEntries(FILTERS.map((name, index) => [name, chosen[index] ?? ""]))
  return {
    ...values,
    conditions: values.conditions.map((rule) =>
      isMinimum(rule) ? { ...rule, args: { ...rule.args, ...args } } : rule,
    ),
  }
}

function newRule(code: string): RuleForm[] {
  const def = findDef([...ACTION_DEFS, ...CONDITION_DEFS], code)
  return def ? [emptyRule(def)] : []
}

/** Limits a new promotion to one customer group. */
export const forGroup = (groupIds: string): RuleForm[] =>
  newRule("customerGroup").map((rule) => ({ ...rule, args: { ...rule.args, groupIds } }))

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
  const audience = audienceOf(kind)
  const known = [...audience, ...(kind === "buyXGetY" ? [] : MINIMUM)]
  if (kind === "shipping") known.push("shipsTo")
  const fits =
    count(known) === values.conditions.length &&
    count(audience) <= 1 &&
    count(MINIMUM) <= 1 &&
    count(["shipsTo"]) <= 1 &&
    values.conditions.every((rule) => {
      if (!isMinimum(rule)) return true
      if (rule.code === "containsProducts" && !filled(rule, "minQuantity")) return false
      const own = filters(rule).join("|")
      const chosen = filters(kind === "products" ? values.actions[0] : undefined).join("|")
      return own === "||" || own === chosen
    })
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
  if (kind !== "custom" && kind !== "buyXGetY" && !has("bp", "amount")) {
    errors.actions = m.enter_what_the_customer_saves()
  } else if (kind === "products" && !has(...FILTERS)) {
    errors.actions = m.choose_at_least_one_product_or_collection()
  }
  if (kind === "buyXGetY") {
    if (!has("buyQuantity", "buyAmount")) errors.actions = m.enter_what_the_customer_has_to_buy()
    else if (!has("buyProductIds", "buyVariantIds", "buyCollectionIds"))
      errors.actions = m.choose_the_products_the_customer_has_to_buy()
    else if (!has("getProductIds", "getVariantIds", "getCollectionIds"))
      errors.actions = m.choose_the_products_the_customer_gets()
    else if (!has("bp", "amount")) errors.actions = m.enter_what_the_customer_saves()
  }
  const minimum = values.conditions.find(({ code }) => code === "containsProducts")
  if (kind !== "custom" && minimum && !filled(minimum, "minQuantity")) {
    errors.conditions = m.enter_the_minimum_quantity()
  }
  return errors
}
