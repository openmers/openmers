import { m } from "../../paraglide/messages.js"
// Shared vocabulary for the smart-group rule builder.
// Mirrors the closed schema in `packages/core/src/features/customers/groups/smart/ruleSchema.ts`;
// the admin app cannot import that package, so the limits and enums are repeated here.

export const RULE_MAX_CONDITIONS = 12
export const RULE_MAX_DEPTH = 5

export const COUNT_FIELDS = ["orders_count", "paid_orders_count"] as const
export const DATE_FIELDS = [
  "last_order_at",
  "first_order_at",
  "created_at",
  "abandoned_cart_at",
] as const
export const FLAG_FIELDS = ["has_account", "email_verified"] as const
export const LABEL_FIELDS = ["tag", "group", "city"] as const
export const CONSENT_CHANNELS = ["email", "sms", "call", "push"] as const
export const CONSENT_PURPOSES = ["marketing", "analytics"] as const
export const CUSTOMER_SOURCES = ["checkout", "register", "admin", "import", "marketplace"] as const

export const SOURCE_LABELS: Record<CustomerSource, string> = {
  checkout: m.source_checkout(),
  register: m.source_register(),
  admin: m.source_admin(),
  import: m.source_import(),
  marketplace: m.source_marketplace(),
}

export type CountField = (typeof COUNT_FIELDS)[number]
export type DateField = (typeof DATE_FIELDS)[number]
export type FlagField = (typeof FLAG_FIELDS)[number]
export type LabelField = (typeof LABEL_FIELDS)[number]
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number]
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number]
export type CustomerSource = (typeof CUSTOMER_SOURCES)[number]

export type RuleFieldKey =
  | CountField
  | "total_paid"
  | DateField
  | FlagField
  | "country"
  | LabelField
  | "source"
  | "consent"

export const RULE_FIELDS: readonly { key: RuleFieldKey; label: string }[] = [
  { key: "orders_count", label: m.order_count() },
  { key: "paid_orders_count", label: m.paid_order_count() },
  { key: "total_paid", label: m.total_paid() },
  { key: "last_order_at", label: m.last_order_date() },
  { key: "first_order_at", label: m.first_order_date() },
  { key: "created_at", label: m.signed_up() },
  { key: "abandoned_cart_at", label: m.left_a_full_cart() },
  { key: "has_account", label: m.has_account() },
  { key: "email_verified", label: m.email_verified() },
  { key: "country", label: m.country() },
  { key: "city", label: m.city() },
  { key: "tag", label: m.tag() },
  { key: "group", label: m.group() },
  { key: "source", label: m.source() },
  { key: "consent", label: m.consent() },
]

type DraftNode = { id?: string }

export type CountDraft = DraftNode & {
  kind: "count"
  field: CountField
  op: ">=" | "<=" | "="
  value: string
}
export type TotalPaidDraft = DraftNode & {
  kind: "total_paid"
  currency: string
  op: ">=" | "<="
  value: string
}
export type DateDraft = DraftNode & {
  kind: "date"
  field: DateField
  op: "within_days" | "older_than_days"
  value: string
}
export type FlagDraft = DraftNode & { kind: "flag"; field: FlagField; value: boolean }
export type CountryDraft = DraftNode & { kind: "country"; value: string }
export type LabelDraft = DraftNode & {
  kind: "label"
  field: LabelField
  op: "in" | "not_in"
  value: string
}
export type SourceDraft = DraftNode & {
  kind: "source"
  op: "in" | "not_in"
  value: CustomerSource[]
}
export type ConsentDraft = DraftNode & {
  kind: "consent"
  channel: ConsentChannel
  purpose: ConsentPurpose
  value: "granted" | "withdrawn"
}
export type SmartRuleGroup = DraftNode & {
  kind: "group"
  mode: "all" | "any"
  conditions: SmartRuleCondition[]
}
export type SmartRuleCondition =
  | CountDraft
  | TotalPaidDraft
  | DateDraft
  | FlagDraft
  | CountryDraft
  | LabelDraft
  | SourceDraft
  | ConsentDraft
  | SmartRuleGroup

export type SmartGroupDraft = {
  id?: string
  name: string
  description: string
  rule: SmartRuleGroup
}

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const pick = <T extends string>(options: readonly T[], value: unknown, fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback

export const textValue = (value: unknown): string =>
  typeof value === "number" && Number.isFinite(value) ? String(value) : ""

export const listValue = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []

let sequence = 0

/** Stable React key for a draft node; not serialized into the stored rule. */
export function withDraftId<T extends object>(value: T): T & { id: string } {
  sequence += 1
  return { ...value, id: `draft-${sequence}` }
}

/** A fresh condition for one field key, with neutral values. */
export function emptyCondition(key: RuleFieldKey): SmartRuleCondition {
  return withDraftId(freshCondition(key))
}

function freshCondition(key: RuleFieldKey): SmartRuleCondition {
  if (key === "orders_count" || key === "paid_orders_count")
    return { kind: "count", field: key, op: ">=", value: "1" }
  if (key === "total_paid") return { kind: "total_paid", currency: "USD", op: ">=", value: "" }
  if (
    key === "last_order_at" ||
    key === "first_order_at" ||
    key === "created_at" ||
    key === "abandoned_cart_at"
  )
    return { kind: "date", field: key, op: "within_days", value: "30" }
  if (key === "has_account" || key === "email_verified")
    return { kind: "flag", field: key, value: true }
  if (key === "country") return { kind: "country", value: "" }
  if (key === "tag" || key === "group" || key === "city")
    return { kind: "label", field: key, op: "in", value: "" }
  if (key === "source") return { kind: "source", op: "in", value: ["checkout"] }
  return { kind: "consent", channel: "email", purpose: "marketing", value: "granted" }
}

export const emptyGroup = (): SmartRuleGroup =>
  withDraftId({ kind: "group", mode: "all", conditions: [] })

export const defaultRuleDraft = (): SmartRuleGroup => ({
  kind: "group",
  mode: "all",
  conditions: [emptyCondition("orders_count")],
})

export function countLeaves(group: SmartRuleGroup): number {
  return group.conditions.reduce(
    (total, condition) => total + (condition.kind === "group" ? countLeaves(condition) : 1),
    0,
  )
}
