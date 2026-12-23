import { taxCategories } from "@openmers/db"
import { inArray } from "drizzle-orm"
import { withCheckedFields } from "../products/assertExtensionFields"
import { newProductInScope, type ProductScope } from "../products/scopeGuard"
import {
  type CatalogCtx,
  CatalogError,
  type CatalogErrorCode,
  type CreateProductInput,
} from "../products/types"
import { findBySku, planUpdate } from "./planUpdate"
import { UPSERT_MAX_ENTRIES } from "./upsertMany"

/** What an upsert would do without writing; `publicId`/`version` are unknown for a new product. */
export type ProductUpsertPreviewResult =
  | {
      index: number
      ok: true
      status: "created" | "updated" | "unchanged"
      publicId: string | null
      version: number | null
    }
  | { index: number; ok: false; code: CatalogErrorCode; message: string }

/** Same refusal the create write maps from its `tax_category_id` NOT NULL failure. */
async function assertTaxCategories(ctx: CatalogCtx, entry: CreateProductInput): Promise<void> {
  const codes = [...new Set(entry.variants.map((variant) => variant.taxCategoryCode))]
  const found = await ctx.platform.db
    .select({ code: taxCategories.code })
    .from(taxCategories)
    .where(inArray(taxCategories.code, codes))
  const known = new Set(found.map((row) => row.code))
  const missing = codes.find((code) => !known.has(code))
  if (missing !== undefined) {
    throw new CatalogError("INVALID_INPUT", `tax category not found: ${missing}`)
  }
}

async function planOne(
  ctx: CatalogCtx,
  entry: CreateProductInput,
  mayUpdate?: (publicId: string) => Promise<boolean>,
  mayCreate?: () => Promise<boolean>,
): Promise<Omit<Extract<ProductUpsertPreviewResult, { ok: true }>, "index" | "ok">> {
  const sku = entry.variants[0]?.sku?.trim()
  if (!sku) throw new CatalogError("INVALID_INPUT", "at least one variant and an SKU are required")

  const row = await findBySku(ctx, sku)
  if (!row) {
    // A create writes every variant; an update only checks the primary variant's code (`planUpdate`).
    await withCheckedFields(ctx.platform.db, "product", entry)
    await assertTaxCategories(ctx, entry)
    if (mayCreate && !(await mayCreate())) {
      throw new CatalogError("FORBIDDEN", "the product would be outside your access policy")
    }
    return { status: "created", publicId: null, version: null }
  }
  if (mayUpdate && !(await mayUpdate(row.publicId))) {
    throw new CatalogError("NOT_FOUND", "product not found")
  }

  const { unchanged } = await planUpdate(ctx, row, entry)
  return {
    status: unchanged ? "unchanged" : "updated",
    publicId: row.publicId,
    version: row.version,
  }
}

/**
 * Read-only counterpart of `upsertMany`: resolves the natural key and computes the same
 * created/updated/unchanged decision, but never calls `createProduct` or `updateProduct`. The plan can
 * still differ from the write for data the write validates later (for example a taken slug or SKU).
 * `scope` refuses a new row the write would refuse; every new product gets the same links, so it is
 * checked once per call.
 */
export async function previewUpsertMany(
  ctx: CatalogCtx,
  entries: readonly CreateProductInput[],
  mayUpdate?: (publicId: string) => Promise<boolean>,
  scope?: ProductScope,
): Promise<ProductUpsertPreviewResult[]> {
  if (entries.length === 0 || entries.length > UPSERT_MAX_ENTRIES) {
    throw new CatalogError(
      "INVALID_INPUT",
      `entry count must be between 1 and ${UPSERT_MAX_ENTRIES}`,
    )
  }
  let allowed: Promise<boolean> | undefined
  const mayCreate = scope && (() => (allowed ??= newProductInScope(ctx, scope)))
  const results: ProductUpsertPreviewResult[] = []
  for (const [index, entry] of entries.entries()) {
    try {
      results.push({ index, ok: true, ...(await planOne(ctx, entry, mayUpdate, mayCreate)) })
    } catch (error) {
      if (!(error instanceof CatalogError)) throw error
      results.push({ index, ok: false, code: error.code, message: error.message })
    }
  }
  return results
}
