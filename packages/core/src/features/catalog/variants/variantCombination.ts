import {
  optionValues,
  productOptions,
  products,
  productVariants,
  variantOptionValues,
} from "@openmers/db"
import { and, eq, isNull, ne, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, type Db, guardedInsertStatement } from "../../../platform"
import { assertOptionCombinations } from "../products/assertOptionCombinations"
import { optionIdByCode, optionValueIdByCode, variantIdByPublicId } from "../products/statements"
import { CatalogError } from "../products/types"

type Entry = { option: string; value: string }

function comboKey(entries: readonly Entry[]): string {
  return entries
    .map((e) => `${e.option.trim()}=${e.value.trim()}`)
    .sort()
    .join("|")
}

/**
 * A new combination for an existing variant: one known value per product option and not already carried
 * by another live variant of the product. Read before the batch; the unique indexes are the last gate.
 */
export async function assertVariantCombination(
  db: Db,
  productPublicId: string,
  variantPublicId: string,
  entries: readonly Entry[],
): Promise<void> {
  const rows = await db
    .select({ option: productOptions.code, value: optionValues.code })
    .from(productOptions)
    .innerJoin(products, eq(products.id, productOptions.productId))
    .innerJoin(optionValues, eq(optionValues.optionId, productOptions.id))
    .where(eq(products.publicId, productPublicId))
  const options = new Map<string, { code: string }[]>()
  for (const row of rows) {
    options.set(row.option, [...(options.get(row.option) ?? []), { code: row.value }])
  }
  assertOptionCombinations(
    [...options].map(([code, values]) => ({ code, values })),
    [{ optionValues: entries }],
  )
  const key = comboKey(entries)
  if (key.length === 0) return

  const others = await db
    .select({
      variant: productVariants.publicId,
      option: productOptions.code,
      value: optionValues.code,
    })
    .from(variantOptionValues)
    .innerJoin(productVariants, eq(productVariants.id, variantOptionValues.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .innerJoin(productOptions, eq(productOptions.id, variantOptionValues.optionId))
    .innerJoin(optionValues, eq(optionValues.id, variantOptionValues.optionValueId))
    .where(
      and(
        eq(products.publicId, productPublicId),
        isNull(productVariants.deletedAt),
        ne(productVariants.publicId, variantPublicId),
      ),
    )
  const byVariant = new Map<string, Entry[]>()
  for (const row of others) {
    byVariant.set(row.variant, [...(byVariant.get(row.variant) ?? []), row])
  }
  for (const combo of byVariant.values()) {
    if (comboKey(combo) === key) {
      throw new CatalogError("INVALID_INPUT", `duplicate combination: ${key}`)
    }
  }
}

/**
 * Write-time half of the check above: true while no other live variant carries every value in `entries`.
 * Two writers can both pass the read; inside their batches only the first one still matches this.
 */
export function combinationFreeGuard(
  productPublicId: string,
  variantPublicId: string,
  entries: readonly Entry[],
): SQL {
  const ids = entries.map((entry) =>
    optionValueIdByCode(productPublicId, entry.option.trim(), entry.value.trim()),
  )
  return sql`NOT EXISTS (SELECT 1 FROM ${variantOptionValues}
    JOIN ${productVariants} ON ${productVariants.id} = ${variantOptionValues.variantId}
    WHERE ${productVariants.publicId} <> ${variantPublicId}
      AND ${productVariants.deletedAt} IS NULL
      AND ${variantOptionValues.optionValueId} IN (${sql.join(ids, sql`, `)})
    GROUP BY ${variantOptionValues.variantId}
    HAVING count(*) = ${ids.length})`
}

/** Replaces the variant's option value rows (rows are never updated: delete + insert), all under `guard`. */
export function replaceVariantOptionValues(
  db: Db,
  productPublicId: string,
  variantPublicId: string,
  entries: readonly Entry[],
  now: number,
  guard: SQL,
): AtomicStatement[] {
  const variantId = variantIdByPublicId(variantPublicId)
  return [
    db
      .delete(variantOptionValues)
      .where(and(eq(variantOptionValues.variantId, variantId), guard))
      .toSQL(),
    ...entries.map((entry) =>
      guardedInsertStatement(
        variantOptionValues,
        {
          variantId,
          optionId: optionIdByCode(productPublicId, entry.option.trim()),
          optionValueId: optionValueIdByCode(
            productPublicId,
            entry.option.trim(),
            entry.value.trim(),
          ),
          createdAt: now,
        },
        guard,
      ),
    ),
  ]
}
