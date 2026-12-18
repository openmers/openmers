import { taxCategories } from "@openmers/db"
import { inArray } from "drizzle-orm"
import { inChunks } from "../../../platform"
import type { CatalogCtx, CreateProductInput } from "../products/types"

/** One entry whose tax category code is missing, by entry index and 0-based position in the batch. */
export type UnknownTaxCategory = { index: number; code: string }

/**
 * Preview helper: reports one unknown tax category code per entry (first variant with one) without
 * throwing. Entries with a found product do not write variants, so a preview still surfaces the code
 * as a warning while the import path stays unchanged.
 */
export async function findUnknownTaxCategories(
  ctx: CatalogCtx,
  entries: readonly CreateProductInput[],
): Promise<UnknownTaxCategory[]> {
  const codes = [
    ...new Set(
      entries.flatMap((entry) => entry.variants.map((variant) => variant.taxCategoryCode)),
    ),
  ]
  const found = await inChunks(codes, (chunk) =>
    ctx.platform.db
      .select({ code: taxCategories.code })
      .from(taxCategories)
      .where(inArray(taxCategories.code, chunk)),
  )
  const known = new Set(found.map((row) => row.code))
  const out: UnknownTaxCategory[] = []
  for (const [index, entry] of entries.entries()) {
    const missing = entry.variants
      .map((variant) => variant.taxCategoryCode)
      .find((code) => !known.has(code))
    if (missing !== undefined) out.push({ index, code: missing })
  }
  return out
}
