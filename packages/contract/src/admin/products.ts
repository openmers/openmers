import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { fieldConditionSchema } from "../shared/fieldCondition"
import { cursorInputSchema, pageSchema } from "../shared/pagination"
import {
  adminProductsCreateMany,
  adminProductsDeleteMany,
  adminProductsImportCsv,
  adminProductsUpdateMany,
  adminProductsUpsertMany,
  PRODUCT_IMPORT_MAX_CSV_CHARS,
  productImportResultSchema,
  productImportRowSchema,
} from "./productBulk"
import { adminProductsDigital } from "./productDigital"
import { adminProductsLabels, adminProductsUsedOptions } from "./productLabels"
import { productListItemSchema } from "./productListItem"
import { adminProductsMedia } from "./productMedia"
import { adminProductsSetOptions } from "./productOptions"
import { adminProductsRelated } from "./productRelated"
import {
  productCreateInputSchema,
  productRefSchema,
  productStatusSchema,
  productUpdateInputSchema,
  variantInputSchema,
  writeResultSchema,
} from "./productSchemas"
import { adminVariantsUpdateMany, variantUpdateSchema } from "./variantBulk"
import { adminVariantsSetComponents } from "./variantComponents"
import { facetValueDetailSchema, variantDetailSchema } from "./variantDetail"

export {
  productCreateInputSchema,
  productStatusSchema,
  productUpdateInputSchema,
} from "./productSchemas"

// Admin catalog surface (roadmap 15.3, 15.11): product + variant writes and normalized reads.
// The read model (`catalog_index`, `product_view`) and shop endpoints are out of scope for this file.

const productDetailSchema = z.object({
  publicId: z.string(),
  version: z.number().int(),
  status: productStatusSchema,
  publishAt: z.number().int().nullable(),
  robots: z.string().nullable(),
  vendor: z.string().nullable(),
  productType: z.string().nullable(),
  googleCategory: z.string().nullable(),
  tags: z.array(z.string()),
  personalization: z.record(z.string(), z.unknown()).nullable(),
  withdrawalExemptKind: z.string().nullable(),
  customFields: z.record(z.string(), z.unknown()).nullable(),
  metadata: z.record(z.string(), z.unknown()).nullable(),
  privateMetadata: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  translations: z.array(
    z.object({
      lang: z.string(),
      name: z.string(),
      slug: z.string(),
      description: z.string().nullable(),
      seoTitle: z.string().nullable(),
      seoDescription: z.string().nullable(),
    }),
  ),
  options: z.array(
    z.object({
      code: z.string(),
      position: z.number().int(),
      name: z.string(),
      values: z.array(z.object({ code: z.string(), position: z.number().int(), name: z.string() })),
    }),
  ),
  variants: z.array(variantDetailSchema),
  facetValues: z.array(facetValueDetailSchema),
  channels: z.array(z.string()),
})

/** `admin.products.list`: cursor-paginated, `updated_at` descending; only `public_id` is exposed. */
export const adminProductsList = adminProcedure("products:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List products, most recently updated first; filter by name/SKU, vendor, product type, tag or custom fields.",
    }),
  )
  .input(
    cursorInputSchema.extend({
      status: productStatusSchema.optional(),
      q: z.string().trim().max(100).optional(),
      vendor: z.string().max(200).optional(),
      productType: z.string().max(200).optional(),
      tag: z.string().max(200).optional(),
      fields: z
        .array(fieldConditionSchema)
        .max(10)
        .optional()
        .describe(
          "Fields with `rules.filter` on, as `product:<key>` or `variant:<key>`; all have to fit. Values as text: 12.5, true, 2027-01-31, a record's id.",
        ),
    }),
  )
  .output(pageSchema(productListItemSchema))

/** `admin.products.get`: normalized read (write tables), 404 if missing. */
export const adminProductsGet = adminProcedure("products:read")
  .meta(agentTool({ risk: "read", summary: "Read one product with translations and variants." }))
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(productDetailSchema)

/** `admin.products.create`: product + translations + options + variants in one `atomic()`; no price/stock. */
export const adminProductsCreate = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Create a draft product with translations, variants and facet values.",
    }),
  )
  .input(productCreateInputSchema)
  .output(writeResultSchema)

/** `admin.products.update`: conditional on `version`; 409 `CONFLICT` on conflict. */
export const adminProductsUpdate = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Update a product's fields or translations. Changes to an active product are live at once. translations replaces the whole set: send every language with all its fields.",
    }),
  )
  .input(productUpdateInputSchema)
  .output(writeResultSchema)

/** `admin.products.duplicate`: draft copy with free slugs/SKUs; prices and links copied, stock not. */
export const adminProductsDuplicate = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Copy a product as a new draft with unique slugs and SKUs; stock is not copied.",
    }),
  )
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(writeResultSchema)

/** `admin.products.delete`: soft delete; conditional on `version`. */
export const adminProductsDelete = adminProcedure("products:delete")
  .meta(agentTool({ risk: "destructive", summary: "Delete a product and its variants." }))
  .input(productRefSchema)
  .output(writeResultSchema)

export {
  adminProductsCreateMany,
  adminProductsDeleteMany,
  adminProductsImportCsv,
  adminProductsUpsertMany,
  PRODUCT_IMPORT_MAX_CSV_CHARS,
  productImportResultSchema,
  productImportRowSchema,
}

export const adminVariantsCreate = adminProcedure("products:write")
  .meta(agentTool({ risk: "write", summary: "Add a variant with facet values to a product." }))
  .input(z.object({ productPublicId: z.string().min(1).max(64), variant: variantInputSchema }))
  .output(writeResultSchema)

export const adminVariantsUpdate = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Update a product variant, its option values or facet values.",
    }),
  )
  .input(variantUpdateSchema)
  .output(writeResultSchema)

export const adminVariantsRemove = adminProcedure("products:delete")
  .meta(agentTool({ risk: "destructive", summary: "Remove one variant from a product." }))
  .input(
    z.object({
      publicId: z.string().min(1).max(64),
      productPublicId: z.string().min(1).max(64),
      version: z.number().int().min(0),
    }),
  )
  .output(z.object({ ok: z.literal(true), publicId: z.string() }))

export const adminVariantsChangeUnitFactor = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary: "Change a variant's unit factor when it has no open reservation or order.",
    }),
  )
  .input(
    z.object({
      variantId: z.string().min(1).max(64),
      unitFactor: z.number().int().min(1),
    }),
  )
  .output(z.object({ ok: z.literal(true) }))

export const adminProducts = {
  list: adminProductsList,
  labels: adminProductsLabels,
  usedOptions: adminProductsUsedOptions,
  get: adminProductsGet,
  create: adminProductsCreate,
  createMany: adminProductsCreateMany,
  upsertMany: adminProductsUpsertMany,
  importCsv: adminProductsImportCsv,
  update: adminProductsUpdate,
  setOptions: adminProductsSetOptions,
  duplicate: adminProductsDuplicate,
  delete: adminProductsDelete,
  deleteMany: adminProductsDeleteMany,
  updateMany: adminProductsUpdateMany,
  variants: {
    create: adminVariantsCreate,
    update: adminVariantsUpdate,
    updateMany: adminVariantsUpdateMany,
    remove: adminVariantsRemove,
    changeUnitFactor: adminVariantsChangeUnitFactor,
    setComponents: adminVariantsSetComponents,
  },
  digital: adminProductsDigital,
  related: adminProductsRelated,
  media: adminProductsMedia,
}
