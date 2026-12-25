import {
  CONSENT_CHANNELS,
  CONSENT_PURPOSES,
  type ConsentChannel,
  type ConsentPurpose,
  CUSTOMER_SOURCES,
  type CustomerSource,
  emptyGroup,
  isObject,
  listValue,
  pick,
  RULE_MAX_CONDITIONS,
  RULE_MAX_DEPTH,
  type SmartRuleCondition,
  type SmartRuleGroup,
  textValue,
  withDraftId,
} from "./smartGroupRuleFields"

function parseLeaf(raw: Record<string, unknown>): SmartRuleCondition | null {
  const field = raw.field
  if (typeof field !== "string") return null
  switch (field) {
    case "orders_count":
    case "paid_orders_count":
      return {
        kind: "count",
        field,
        op: pick([">=", "<=", "="] as const, raw.op, ">="),
        value: textValue(raw.value) || "0",
      }
    case "total_paid":
      return {
        kind: "total_paid",
        currency: typeof raw.currency === "string" ? raw.currency.toUpperCase() : "USD",
        op: pick([">=", "<="] as const, raw.op, ">="),
        value: textValue(raw.value) || "0",
      }
    case "last_order_at":
    case "first_order_at":
    case "created_at":
    case "abandoned_cart_at":
      return {
        kind: "date",
        field,
        op: pick(["within_days", "older_than_days"] as const, raw.op, "within_days"),
        value: textValue(raw.value) || "0",
      }
    case "has_account":
    case "email_verified":
      return { kind: "flag", field, value: raw.value === true }
    case "country":
      return { kind: "country", value: listValue(raw.value).join(", ").toUpperCase() }
    case "tag":
    case "group":
    case "city":
      return {
        kind: "label",
        field,
        op: pick(["in", "not_in"] as const, raw.op, "in"),
        value: listValue(raw.value).join(", "),
      }
    case "source":
      return {
        kind: "source",
        op: pick(["in", "not_in"] as const, raw.op, "in"),
        value: listValue(raw.value).filter((item): item is CustomerSource =>
          CUSTOMER_SOURCES.includes(item as CustomerSource),
        ),
      }
    case "consent":
      return {
        kind: "consent",
        channel: pick(CONSENT_CHANNELS as readonly ConsentChannel[], raw.channel, "email"),
        purpose: pick(CONSENT_PURPOSES as readonly ConsentPurpose[], raw.purpose, "marketing"),
        value: pick(["granted", "withdrawn"] as const, raw.value, "granted"),
      }
    default:
      return null
  }
}

type Counter = { leaves: number }

function parseItems(items: unknown[], depth: number, counter: Counter): SmartRuleCondition[] {
  const parsed: SmartRuleCondition[] = []
  for (const item of items) {
    if (!isObject(item)) continue
    if (typeof item.field === "string") {
      if (counter.leaves >= RULE_MAX_CONDITIONS) break
      const leaf = parseLeaf(item)
      if (!leaf) continue
      counter.leaves += 1
      parsed.push(withDraftId(leaf))
      continue
    }
    if (depth >= RULE_MAX_DEPTH) continue
    const allItems = Array.isArray(item.all) ? item.all : []
    const anyItems = Array.isArray(item.any) ? item.any : []
    const mode = allItems.length > 0 ? ("all" as const) : ("any" as const)
    const nested = parseItems(mode === "all" ? allItems : anyItems, depth + 1, counter)
    if (nested.length > 0) {
      parsed.push(withDraftId({ kind: "group" as const, mode, conditions: nested }))
    }
  }
  return parsed
}

/** Stored rule → builder draft. Unknown or invalid conditions are dropped, never thrown. */
export function parseRule(rule: unknown): SmartRuleGroup {
  const counter: Counter = { leaves: 0 }
  if (!isObject(rule)) return emptyGroup()
  const all = Array.isArray(rule.all) ? rule.all : []
  const any = Array.isArray(rule.any) ? rule.any : []
  if (all.length > 0 && any.length > 0) {
    const conditions = parseItems(all, 1, counter)
    const nested = parseItems(any, 2, counter)
    if (nested.length > 0)
      conditions.push(withDraftId({ kind: "group", mode: "any", conditions: nested }))
    return withDraftId({ kind: "group", mode: "all", conditions })
  }
  if (any.length > 0)
    return withDraftId({ kind: "group", mode: "any", conditions: parseItems(any, 1, counter) })
  return withDraftId({ kind: "group", mode: "all", conditions: parseItems(all, 1, counter) })
}

/**
 * Whether the builder can hold the rule without changing it. A group with both `all` and `any` only fits
 * at the root, and only when its `any` list has no groups of its own. Rules nested past the
 * builder's maximum depth are refused so that opening them never drops conditions.
 */
export function isEditableRule(rule: unknown, root = true, depth = 1): boolean {
  if (!isObject(rule)) return false
  const all = Array.isArray(rule.all) ? rule.all : []
  const any = Array.isArray(rule.any) ? rule.any : []
  const nested = (items: unknown[]) => items.filter((i) => isObject(i) && !("field" in i))
  if (all.length > 0 && any.length > 0 && (!root || nested(any).length > 0)) return false
  const groups = nested([...all, ...any])
  if (depth >= RULE_MAX_DEPTH) return groups.length === 0
  return groups.every((group) => isEditableRule(group, false, depth + 1))
}
