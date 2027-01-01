import type { ContractClient, contract } from "@openmers/contract"
import { m } from "../../paraglide/messages.js"

type Fields = ContractClient<typeof contract>["admin"]["fieldDefinitions"]
export type FieldDefinition = Awaited<ReturnType<Fields["list"]>>["items"][number]
export type FieldCreate = Parameters<Fields["create"]>[0]
export type FieldPatch = Parameters<Fields["update"]>[0]["patch"]
export type FieldEntity = FieldDefinition["entity"]
export type FieldType = FieldDefinition["type"]
export type FieldRules = FieldDefinition["rules"]
/** Stored values of one record, by field key. */
export type FieldValues = Record<string, unknown>

/** The built-in kinds of records; a content type has its own page. */
export type RecordEntity = Exclude<FieldEntity, `cty_${string}`>

export const entityLabel: Record<RecordEntity, string> = {
  product: m.products(),
  variant: m.variants(),
  collection: m.collections(),
  customer: m.customers(),
  order: m.orders(),
  company: m.companies(),
  page: m.pages(),
  post: m.blog_posts(),
}
/** Records without a page in the shop; their fields are for the team only. */
export const TEAM_ONLY: ReadonlySet<FieldEntity> = new Set(["customer", "order", "company"])
export const ENTITIES = Object.keys(entityLabel) as RecordEntity[]

const TEXTS: ReadonlySet<FieldType> = new Set(["text", "multiline", "richText"])
const NUMBERS: ReadonlySet<FieldType> = new Set([
  "integer",
  "decimal",
  "rating",
  "weight",
  "dimension",
  "volume",
  "measurement",
])
/** What the lowest and the highest limit of the type are called; null when it has none. */
export const limitLabel = (type: FieldType): { min: string; max: string } | null =>
  TEXTS.has(type) || type === "id"
    ? { min: m.shortest_length(), max: m.longest_length() }
    : NUMBERS.has(type)
      ? { min: m.lowest_value(), max: m.highest_value() }
      : type === "date" || type === "dateTime"
        ? { min: m.earliest_date(), max: m.latest_date() }
        : null
export const canTranslate = (type: FieldType) => TEXTS.has(type)

/** Whether two records hold the same values, whatever the order of their keys. */
export function sameValues(a: FieldValues | null | undefined, b: FieldValues | null | undefined) {
  const text = (values: FieldValues | null | undefined) =>
    JSON.stringify(Object.entries(values ?? {}).sort(([x], [y]) => x.localeCompare(y)))
  return text(a) === text(b)
}

/** Epoch milliseconds → the local `2026-05-01T09:30` a browser field takes. */
export function localTime(value: unknown): string {
  if (typeof value !== "number") return ""
  const date = new Date(value)
  return new Date(value - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
