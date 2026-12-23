import { z } from "zod"

export const facetValueDetailSchema = z.object({ facetCode: z.string(), code: z.string() })

const storedUnitMeasure = z.object({
  quantity: z.number(),
  unit: z.string(),
  perQuantity: z.number(),
  perUnit: z.string(),
})

/** A variant as the write tables hold it. */
export const variantDetailSchema = z.object({
  publicId: z.string(),
  sku: z.string(),
  barcode: z.string().nullable(),
  taxCategoryCode: z.string(),
  weight: z.number().int().nullable(),
  length: z.number().int().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  trackInventory: z.boolean(),
  allowBackorder: z.boolean(),
  backorderFloor: z.number().int().nullable(),
  minOrderQty: z.number().int().nullable(),
  orderMultiple: z.number().int().nullable(),
  fulfillmentType: z.enum(["physical", "digital"]),
  giftCard: z.boolean(),
  leadTimeDays: z.number().int().nullable(),
  cost: z.number().int().nullable(),
  costCurrency: z.string().nullable(),
  originCountry: z.string().nullable(),
  hsCode: z.string().nullable(),
  unitMeasure: storedUnitMeasure.nullable(),
  customFields: z.record(z.string(), z.unknown()).nullable(),
  version: z.number().int(),
  optionValues: z.array(z.object({ option: z.string(), value: z.string() })),
  facetValues: z.array(facetValueDetailSchema),
  channels: z.array(z.string()),
  components: z.array(
    z.object({
      variantId: z.string(),
      sku: z.string(),
      name: z.string(),
      quantity: z.number().int(),
    }),
  ),
})
