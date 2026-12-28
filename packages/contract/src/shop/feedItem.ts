import { z } from "zod"
import { shopImage } from "./image"

/** One variant for shopping sites, as its product page shows it. */
export const shopFeedItem = z.object({
  product: z.string(),
  variant: z.string(),
  slug: z.string(),
  name: z.string(),
  options: z.string(),
  /** Value code per option code, in the shop's order; empty when the product has one variant. */
  choice: z.record(z.string(), z.string()),
  sku: z.string(),
  brand: z.string().nullable(),
  description: z.string().nullable(),
  productType: z.string().nullable(),
  googleCategory: z.string().nullable(),
  barcode: z.string().nullable(),
  price: z.number().int().nullable(),
  /** Price before the discount; `null` when it is not reduced. */
  was: z.number().int().nullable(),
  currency: z.string(),
  stockBucket: z.enum(["out", "low", "in_stock"]),
  image: shopImage.nullable(),
})
