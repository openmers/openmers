import type { FieldType } from "./fieldKinds"

// Where a product's or variant's own field can be used besides its page: to narrow down the product
// list, as a condition of an automatic collection, and only for some categories of products.

export const CONDITION_OPS = [
  "is",
  "is_not",
  "contains",
  "not_contains",
  "starts_with",
  "less_than",
  "more_than",
] as const
export type ConditionOp = (typeof CONDITION_OPS)[number]

const TEXT: readonly ConditionOp[] = ["is", "is_not", "contains", "not_contains", "starts_with"]
const NUMBER: readonly ConditionOp[] = ["is", "is_not", "less_than", "more_than"]
const CHOICE: readonly ConditionOp[] = ["is", "is_not"]
const OPS: Partial<Record<FieldType, readonly ConditionOp[]>> = {
  text: TEXT,
  email: TEXT,
  id: TEXT,
  url: TEXT,
  integer: NUMBER,
  decimal: NUMBER,
  rating: NUMBER,
  date: NUMBER,
  boolean: ["is"],
  color: CHOICE,
  language: CHOICE,
  reference: CHOICE,
}

type Field = {
  entity: string
  type: FieldType
  list: boolean
  rules: { choices?: string[]; to?: string }
}

/** The comparisons a field knows; none for a type that cannot be compared. */
export const opsOf = ({ type, rules }: Pick<Field, "type" | "rules">): readonly ConditionOp[] =>
  rules.choices?.length ? CHOICE : rules.to === "mixed" ? [] : (OPS[type] ?? [])

/** Records a field can be limited to some categories of, filtered by and collected by. */
export const isProductField = (entity: string) => entity === "product" || entity === "variant"

export const canFilter = (field: Field) => isProductField(field.entity) && opsOf(field).length > 0

/** A condition compares one value, and a collection never follows what is unique to each product. */
export const canCondition = (field: Field) =>
  canFilter(field) && !field.list && !["id", "url", "reference"].includes(field.type)

/** How a condition or a filter names a field: `product:material`. */
export const fieldRef = ({ entity, key }: { entity: string; key: string }) =>
  `${entity}:${key}` as `product:${string}` | `variant:${string}`

const fold = (text: string) => text.trim().normalize("NFC").toLowerCase()

/**
 * Whether a field belongs to a product. Its categories are product types or Google categories, and
 * one covers everything below it (`Apparel` covers `Apparel > Shirts`); without any it is for all.
 */
export function fitsCategory(
  categories: readonly string[] | undefined,
  product: { productType?: string | null; googleCategory?: string | null },
): boolean {
  if (!categories?.length) return true
  return [product.productType, product.googleCategory].some((own) => {
    const mine = fold(own ?? "")
    return categories.some((category) => {
      const wanted = fold(category)
      return mine === wanted || mine.startsWith(`${wanted} >`)
    })
  })
}
