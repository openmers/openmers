import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { bulkInput, bulkResults } from "../shared/bulk"
import { errorCodeSchema } from "../shared/errors"
import {
  labelOrNull,
  productCreateInputSchema,
  productRefSchema,
  productStatusSchema,
  writeResultSchema,
} from "./productSchemas"

// Bulk catalog writes (07-istemciler/05-agentic-builder §4): one request, one result per entry, so the
// agent does not make 500 single calls. Each entry runs the same single-product core function.

/** `admin.products.createMany`: up to 100 drafts in one request, one result per entry. */
export const adminProductsCreateMany = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Create up to 100 draft products in one call; per-entry results.",
    }),
  )
  .input(bulkInput(productCreateInputSchema))
  .output(bulkResults(writeResultSchema))

/** `admin.products.deleteMany`: up to 100 soft deletes in one request, one result per entry. */
export const adminProductsDeleteMany = adminProcedure("products:delete")
  .meta(
    agentTool({
      risk: "destructive",
      summary: "Delete up to 100 products and their variants; per-entry results.",
    }),
  )
  .input(bulkInput(productRefSchema))
  .output(bulkResults(writeResultSchema))

/** `admin.products.updateMany`: the same change on up to 100 products, one result per product. */
export const adminProductsUpdateMany = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Make the same change on up to 100 products: status, brand, product type, tags to add or remove; per-entry results. Changes to active products are live at once.",
    }),
  )
  .input(
    bulkInput(productRefSchema).extend({
      patch: z
        .object({
          status: productStatusSchema.optional(),
          vendor: labelOrNull,
          productType: labelOrNull,
          addTags: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
          removeTags: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
        })
        .refine((patch) => Object.values(patch).some((value) => value !== undefined), {
          message: "give at least one change",
        }),
    }),
  )
  .output(bulkResults(writeResultSchema))

/** One upsert entry's value: what happened and which product it hit. */
export const productUpsertResultSchema = z.object({
  status: z.enum(["created", "updated", "unchanged"]),
  publicId: z.string(),
  version: z.number().int(),
})

/**
 * `admin.products.upsertMany`: up to 100 idempotent upserts keyed by the first variant's SKU; an
 * unchanged entry writes nothing, so the same import can run twice.
 */
export const adminProductsUpsertMany = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Upsert up to 100 products by primary variant SKU; per-entry created/updated/unchanged results.",
    }),
  )
  .input(bulkInput(productCreateInputSchema))
  .output(bulkResults(productUpsertResultSchema))

/** Upper bound for the raw CSV text accepted by `products.importCsv` (bytes of UTF-16 code units). */
export const PRODUCT_IMPORT_MAX_CSV_CHARS = 1_000_000

/** One CSV line's outcome: a preview or committed status, or a typed row error. */
export const productImportRowSchema = z.discriminatedUnion("ok", [
  z.object({
    line: z.number().int().positive(),
    ok: z.literal(true),
    status: z.enum(["created", "updated", "unchanged"]),
    publicId: z.string().nullable(),
    version: z.number().int().nullable(),
    sku: z.string().optional(),
    /** Set when the row repeats an earlier row's SKU: the later row overwrites the earlier one. */
    warning: z.string().max(500).optional(),
  }),
  z.object({
    line: z.number().int().positive(),
    ok: z.literal(false),
    code: errorCodeSchema,
    message: z.string().max(500).optional(),
  }),
])

/** Preview-only row whose tax category code does not exist; import still runs unchanged. */
const productImportUnknownTaxCategorySchema = z.object({
  line: z.number().int().positive(),
  code: z.string().min(1).max(100),
})

export const productImportResultSchema = z.object({
  dryRun: z.boolean(),
  total: z.number().int().nonnegative(),
  counts: z.object({
    created: z.number().int().nonnegative(),
    updated: z.number().int().nonnegative(),
    unchanged: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
  }),
  rows: z.array(productImportRowSchema),
  /** Set on previews: rows whose tax category code is unknown, reported as warnings. */
  unknownTaxCategories: z.array(productImportUnknownTaxCategorySchema).optional(),
})

/**
 * `admin.products.importCsv`: parse product CSV text and preview (`dryRun`) or write the rows through
 * the same `upsertMany` path as the bulk API; every row keeps its CSV line number.
 */
export const adminProductsImportCsv = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Preview or import up to 50 products from CSV text (sku, name, taxCategoryCode, price, stock, status, ...); per-line results.",
    }),
  )
  .input(
    z.object({
      csv: z.string().min(1).max(PRODUCT_IMPORT_MAX_CSV_CHARS),
      dryRun: z.boolean().optional(),
    }),
  )
  .output(productImportResultSchema)
