import { z } from "zod"
import { unitMeasureSchema } from "../shared/unitMeasure"

// Product input schemas shared by `admin.products.*` and the bulk product endpoints.

const langSchema = z.string().trim().min(2).max(10)
const codeSchema = z.string().trim().min(1).max(100)
/** Optional: empty/missing means "keep the stored slug or generate one from the name". */
const slugSchema = z.string().trim().max(200).optional()
const nameSchema = z.string().trim().min(1).max(300)
const intOrNull = z.number().int().min(0).nullish()
const jsonObject = z.record(z.string(), z.unknown()).nullish()
const facetValuesSchema = z
  .array(z.object({ facetCode: codeSchema, code: codeSchema }))
  .max(100)
  .optional()

/** Only `active` products are visible to the shop; create defaults to `draft`. */
export const productStatusSchema = z.enum(["draft", "active", "archived"])

const translationSchema = z.object({
  lang: langSchema,
  name: nameSchema,
  slug: slugSchema,
  description: z.string().max(50_000).nullish(),
  seoTitle: z.string().max(200).nullish(),
  seoDescription: z.string().max(500).nullish(),
})

export const optionSchema = z.object({
  code: codeSchema,
  name: nameSchema,
  position: z.number().int().min(0).optional(),
  values: z
    .array(
      z.object({
        code: codeSchema,
        name: nameSchema,
        position: z.number().int().min(0).optional(),
      }),
    )
    .min(1)
    .max(100),
})

export const variantInputSchema = z.object({
  /** Missing on create means "make one from the product's name and the option values". */
  sku: z.string().trim().min(1).max(200).optional(),
  taxCategoryCode: codeSchema,
  barcode: z.string().trim().max(100).nullish(),
  weight: intOrNull,
  length: intOrNull,
  width: intOrNull,
  height: intOrNull,
  trackInventory: z.boolean().optional(),
  allowBackorder: z.boolean().optional(),
  backorderFloor: z.number().int().max(0).nullish(),
  minOrderQty: intOrNull,
  orderMultiple: intOrNull,
  fulfillmentType: z.enum(["physical", "digital"]).optional(),
  giftCard: z
    .boolean()
    .optional()
    .describe(
      "Sell it as a gift card: digital, untaxed, without stock. The buyer of a paid order gets one code per piece, worth what they paid.",
    ),
  leadTimeDays: intOrNull,
  cost: intOrNull.describe("What one piece costs the shop, minor units of the channel's currency."),
  originCountry: z
    .string()
    .trim()
    .regex(/^[A-Z]{2}$/, "use a two-letter country code")
    .nullish()
    .describe("Country it was made in, for customs."),
  hsCode: z
    .string()
    .trim()
    .regex(/^\d{4,6}(\.?\d{2}){0,4}$/, "use 6 to 12 digits")
    .nullish()
    .describe("Harmonized System code, for customs."),
  unitMeasure: unitMeasureSchema
    .nullish()
    .describe("What one piece contains; the shop then shows the price per litre, kilogram…"),
  /** Given = replace the whole set of custom field values. */
  customFields: jsonObject,
  optionValues: z
    .array(z.object({ option: codeSchema, value: codeSchema }))
    .max(20)
    .optional(),
  /** Omitted = unchanged, given = replace the whole set, `[]` clears. */
  facetValues: facetValuesSchema,
})

export const labelOrNull = z.string().trim().min(1).max(200).nullish()

const productPatchSchema = z.object({
  status: productStatusSchema.optional(),
  publishAt: z
    .number()
    .int()
    .nullish()
    .describe(
      "Epoch ms at which a draft goes live by itself (within five minutes); null clears it.",
    ),
  robots: z.string().max(200).nullish(),
  vendor: labelOrNull.describe("Brand or maker; shown to shoppers and sent to shopping sites."),
  productType: labelOrNull.describe("What kind of product it is, e.g. T-shirt."),
  googleCategory: labelOrNull.describe(
    "Google product category for shopping sites: its number or full path, e.g. 212 or Apparel & Accessories > Clothing.",
  ),
  tags: z
    .array(z.string().trim().min(1).max(100))
    .max(100)
    .nullish()
    .describe("Free labels for finding and grouping products; replaces the whole list."),
  personalization: jsonObject,
  withdrawalExemptKind: z.string().max(50).nullish(),
  customFields: jsonObject,
  metadata: jsonObject,
  privateMetadata: jsonObject,
})

/** `optionValues` given = replace the whole combination (one value per product option). */
export const variantPatchSchema = variantInputSchema
  .partial()
  .extend({ taxCategoryCode: codeSchema.optional() })

/** Input of `admin.products.create`; exported so clients validate forms with the same rules. */
export const productCreateInputSchema = z.object({
  publicId: z.string().min(1).max(64).optional(),
  translations: z.array(translationSchema).min(1).max(50),
  options: z.array(optionSchema).max(20).optional(),
  variants: z.array(variantInputSchema).min(1).max(500),
  facetValues: facetValuesSchema,
  ...productPatchSchema.shape,
})

/** Input of `admin.products.update`; exported so clients validate forms with the same rules. */
export const productUpdateInputSchema = z.object({
  publicId: z.string().min(1).max(64),
  version: z.number().int().min(0),
  translations: z.array(translationSchema).min(1).max(50).optional(),
  /** Omitted = unchanged, given = replace the whole set, `[]` clears. */
  facetValues: facetValuesSchema,
  patch: productPatchSchema,
})

/** Result of a single product write (`ok` plus the id and the new version). */
export const writeResultSchema = z.object({
  ok: z.literal(true),
  publicId: z.string(),
  version: z.number().int(),
})

/** Delete input: the id and the version the caller saw. */
export const productRefSchema = z.object({
  publicId: z.string().min(1).max(64),
  version: z.number().int().min(0),
})
