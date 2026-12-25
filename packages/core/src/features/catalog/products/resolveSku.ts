import { toSlug } from "@openmers/contract/slug"
import { productVariants } from "@openmers/db"
import { and, gte, isNull, lt } from "drizzle-orm"
import type { Db } from "../../../platform"
import type { ProductVariantInput } from "./types"

const MAX_SKU_LENGTH = 200

/**
 * Fills in missing SKUs from the product's slug and the variant's option values
 * (`LINEN-SHIRT-S-RED`), with the smallest free `-2`, `-3`, ... suffix. Given SKUs are only trimmed;
 * the unique index stays the last gate for both.
 */
export async function resolveSkus<T extends ProductVariantInput>(
  db: Db,
  slug: string,
  lang: string,
  variants: readonly T[],
): Promise<Array<T & { sku: string }>> {
  const given = variants.map((variant) => variant.sku?.trim() ?? "")
  if (given.every((sku) => sku.length > 0)) {
    return variants.map((variant, index) => ({ ...variant, sku: given[index] as string }))
  }
  const base = slug.toUpperCase().slice(0, 100)
  // Every generated SKU starts with the base, so one index range holds all possible collisions.
  const rows = await db
    .select({ sku: productVariants.sku })
    .from(productVariants)
    .where(
      and(
        gte(productVariants.sku, base),
        lt(productVariants.sku, `${base}\u{10FFFF}`),
        isNull(productVariants.deletedAt),
      ),
    )
  const taken = new Set([...rows.map((row) => row.sku), ...given])
  return variants.map((variant, index) => {
    if (given[index]) return { ...variant, sku: given[index] }
    const parts = (variant.optionValues ?? []).map((entry) => toSlug(entry.value, lang))
    const full = [base, ...parts.filter(Boolean)].join("-").toUpperCase()
    let sku = full.slice(0, MAX_SKU_LENGTH)
    for (let n = 2; taken.has(sku); n += 1) sku = `${full.slice(0, MAX_SKU_LENGTH - 6)}-${n}`
    taken.add(sku)
    return { ...variant, sku }
  })
}
