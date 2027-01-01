import { products, productVariants } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import type { CheckedCondition } from "../../../fieldDefinitions"

const NUMBERS = ["integer", "decimal", "rating"]

/** Products whose custom field fits; a variant's field fits when one of its live variants does. */
export function fieldFilterSql({ op, value, definition }: CheckedCondition): SQL {
  const { entity, key, type } = definition
  // every value inside: one, those of a list, or those of each language
  const path = `$.${key}`
  const values =
    entity === "product"
      ? sql`FROM json_tree(${products.customFields}, ${path}) f WHERE f.atom IS NOT NULL`
      : sql`FROM ${productVariants}, json_tree(${productVariants.customFields}, ${path}) f
          WHERE ${productVariants.productId} = ${products.id}
            AND ${productVariants.deletedAt} IS NULL AND f.atom IS NOT NULL`
  const wanted = NUMBERS.includes(type) ? Number(value) : value
  // instr, not LIKE: D1 takes only short patterns
  const at = sql`instr(lower(f.atom), lower(${value}))`
  const fits = {
    is:
      type === "boolean"
        ? sql`f.atom = ${value === "true" ? 1 : 0}`
        : typeof wanted === "number"
          ? sql`f.atom = ${wanted}`
          : sql`lower(f.atom) = lower(${wanted})`,
    contains: sql`${at} > 0`,
    starts_with: sql`${at} = 1`,
    less_than: sql`f.atom < ${wanted}`,
    more_than: sql`f.atom > ${wanted}`,
  }
  if (op === "is_not") return sql`NOT EXISTS (SELECT 1 ${values} AND ${fits.is})`
  if (op === "not_contains") return sql`NOT EXISTS (SELECT 1 ${values} AND ${fits.contains})`
  return sql`EXISTS (SELECT 1 ${values} AND ${fits[op]})`
}
