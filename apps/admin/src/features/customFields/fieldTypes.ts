import type { ContractClient, contract } from "@openmers/contract"
import { m } from "../../paraglide/messages.js"

type Fields = ContractClient<typeof contract>["admin"]["fieldDefinitions"]
export type FieldDefinition = Awaited<ReturnType<Fields["list"]>>["items"][number]
export type FieldCreate = Parameters<Fields["create"]>[0]
export type FieldPatch = Parameters<Fields["update"]>[0]["patch"]
export type FieldEntity = FieldDefinition["entity"]
export type FieldType = FieldDefinition["type"]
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

export const typeLabel: Record<FieldType, string> = {
  text: m.single_line_text(),
  multiline: m.multi_line_text(),
  richText: m.rich_text(),
  integer: m.whole_number(),
  decimal: m.decimal_number(),
  boolean: m.yes_or_no(),
  date: m.date(),
  dateTime: m.date_and_time(),
  url: m.link(),
  color: m.color(),
  weight: m.weight(),
  dimension: m.dimension(),
  volume: m.volume(),
  rating: m.rating(),
  reference: m.link_to_a_record(),
}

export const targetLabel: Record<string, string> = {
  product: m.product(),
  collection: m.collection(),
  page: m.page(),
  post: m.blog_post(),
  file: m.file_or_image(),
}

export const UNITS: Partial<Record<FieldType, readonly string[]>> = {
  weight: ["g", "kg", "oz", "lb"],
  dimension: ["mm", "cm", "m", "in", "ft"],
  volume: ["ml", "l", "fl oz", "gal"],
}

const TEXTS: ReadonlySet<FieldType> = new Set(["text", "multiline", "richText"])
/** A text counts characters, a number its value; the rest have no limits. */
/** What the lowest and the highest limit of the type are called; null when it has none. */
export const limitLabel = (type: FieldType): { min: string; max: string } | null =>
  TEXTS.has(type)
    ? { min: m.shortest_length(), max: m.longest_length() }
    : ["integer", "decimal", "rating", "weight", "dimension", "volume"].includes(type)
      ? { min: m.lowest_value(), max: m.highest_value() }
      : null
export const canTranslate = (type: FieldType) => TEXTS.has(type)

/** Whether two records hold the same values, whatever the order of their keys. */
export function sameValues(a: FieldValues | null | undefined, b: FieldValues | null | undefined) {
  const text = (values: FieldValues | null | undefined) =>
    JSON.stringify(Object.entries(values ?? {}).sort(([x], [y]) => x.localeCompare(y)))
  return text(a) === text(b)
}
