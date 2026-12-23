import type { ContractClient, contract } from "@openmers/contract"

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
  product: "Products",
  variant: "Variants",
  collection: "Collections",
  customer: "Customers",
  order: "Orders",
  company: "Companies",
  page: "Pages",
  post: "Blog posts",
}
/** Records without a page in the shop; their fields are for the team only. */
export const TEAM_ONLY: ReadonlySet<FieldEntity> = new Set(["customer", "order", "company"])
export const ENTITIES = Object.keys(entityLabel) as RecordEntity[]

export const typeLabel: Record<FieldType, string> = {
  text: "Single line text",
  multiline: "Multi-line text",
  richText: "Rich text",
  integer: "Whole number",
  decimal: "Decimal number",
  boolean: "Yes or no",
  date: "Date",
  dateTime: "Date and time",
  url: "Link",
  color: "Color",
  weight: "Weight",
  dimension: "Dimension",
  volume: "Volume",
  rating: "Rating",
  reference: "Link to a record",
}

export const targetLabel: Record<string, string> = {
  product: "Product",
  collection: "Collection",
  page: "Page",
  post: "Blog post",
  file: "File or image",
}

export const UNITS: Partial<Record<FieldType, readonly string[]>> = {
  weight: ["g", "kg", "oz", "lb"],
  dimension: ["mm", "cm", "m", "in", "ft"],
  volume: ["ml", "l", "fl oz", "gal"],
}

const TEXTS: ReadonlySet<FieldType> = new Set(["text", "multiline", "richText"])
/** A text counts characters, a number its value; the rest have no limits. */
export const limitLabel = (type: FieldType): string | null =>
  TEXTS.has(type)
    ? "length"
    : ["integer", "decimal", "rating", "weight", "dimension", "volume"].includes(type)
      ? "value"
      : null
export const canTranslate = (type: FieldType) => TEXTS.has(type)

/** Whether two records hold the same values, whatever the order of their keys. */
export function sameValues(a: FieldValues | null | undefined, b: FieldValues | null | undefined) {
  const text = (values: FieldValues | null | undefined) =>
    JSON.stringify(Object.entries(values ?? {}).sort(([x], [y]) => x.localeCompare(y)))
  return text(a) === text(b)
}
