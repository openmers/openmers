import { createProduct } from "../products/createProduct"
import type { ProductScope } from "../products/scopeGuard"
import {
  type CatalogCtx,
  CatalogError,
  type CatalogErrorCode,
  type CreateProductInput,
} from "../products/types"
import { updateProduct } from "../products/updateProduct"
import { updateVariant } from "../variants/updateVariant"
import { findBySku, planUpdate } from "./planUpdate"

// Import path: the same CSV/agent payload can run repeatedly; an identical second run writes nothing.

/** Upper bound for one upsert call (same number as the contract's `BULK_MAX_RECORDS`). */
export const UPSERT_MAX_ENTRIES = 100

/**
 * Natural key: **the SKU of the entry's first variant** (its primary variant).
 *
 * Of the unique keys in the write schema, `products.public_id` is generated (not natural),
 * `product_translations` is unique on `(lang, slug)` only — a product has one slug per language, so
 * there is no single slug column to key on — and `product_variants.sku` is unique globally (partial
 * index over non-deleted rows). The first variant's SKU is therefore the one value that already
 * identifies exactly one product and is always present in the payload.
 *
 * Variants are not replaced by the upsert write: a found product gets its translations and patch fields
 * compared and updated, plus the primary variant's tax category (through `updateVariant`).
 */
export type ProductUpsertStatus = "created" | "updated" | "unchanged"

export type ProductUpsertResult =
  | { index: number; ok: true; status: ProductUpsertStatus; publicId: string; version: number }
  | { index: number; ok: false; code: CatalogErrorCode | "INTERNAL"; message: string }

async function upsertOne(
  ctx: CatalogCtx,
  entry: CreateProductInput,
  mayUpdate?: (publicId: string) => Promise<boolean>,
  scope?: ProductScope,
): Promise<{ status: ProductUpsertStatus; publicId: string; version: number }> {
  const sku = entry.variants[0]?.sku?.trim()
  if (!sku) throw new CatalogError("INVALID_INPUT", "at least one variant and an SKU are required")

  const row = await findBySku(ctx, sku)
  if (!row) return { status: "created", ...(await createProduct(ctx, entry, scope)) }
  // The caller's record-channel check; a product it may not write is reported as missing.
  if (mayUpdate && !(await mayUpdate(row.publicId))) {
    throw new CatalogError("NOT_FOUND", "product not found")
  }

  const plan = await planUpdate(ctx, row, entry)
  if (plan.unchanged) return { status: "unchanged", publicId: row.publicId, version: row.version }
  let version = row.version
  if (!plan.productUnchanged) {
    const written = await updateProduct(ctx, {
      publicId: row.publicId,
      version: row.version,
      translations: plan.translations,
      facetValues: entry.facetValues,
      patch: plan.patch,
    })
    version = written.version
  }
  if (plan.taxCategoryCode !== undefined) {
    await updateVariant(ctx, {
      publicId: row.variantPublicId,
      productPublicId: row.publicId,
      version: row.variantVersion,
      patch: { taxCategoryCode: plan.taxCategoryCode },
    })
  }
  return { status: "updated", publicId: row.publicId, version }
}

/**
 * Product upsert by primary variant SKU: missing -> `createProduct`, found and identical -> no write,
 * found and changed -> `updateProduct`. One request, one result per entry (same index order), and a
 * bad entry reports its typed code without aborting the rest of the batch. `mayUpdate` rejects a found
 * product before it is compared or written; `scope` refuses a create outside it (`createProduct`).
 */
export async function upsertMany(
  ctx: CatalogCtx,
  entries: readonly CreateProductInput[],
  mayUpdate?: (publicId: string) => Promise<boolean>,
  scope?: ProductScope,
): Promise<ProductUpsertResult[]> {
  if (entries.length === 0 || entries.length > UPSERT_MAX_ENTRIES) {
    throw new CatalogError(
      "INVALID_INPUT",
      `entry count must be between 1 and ${UPSERT_MAX_ENTRIES}`,
    )
  }
  const results: ProductUpsertResult[] = []
  for (const [index, entry] of entries.entries()) {
    try {
      results.push({ index, ok: true, ...(await upsertOne(ctx, entry, mayUpdate, scope)) })
    } catch (error) {
      // An unknown (driver) error must not drop the entries already written; report it per row.
      const known = error instanceof CatalogError
      results.push({
        index,
        ok: false,
        code: known ? error.code : "INTERNAL",
        message: known ? error.message : "internal error while writing this entry",
      })
    }
  }
  return results
}
