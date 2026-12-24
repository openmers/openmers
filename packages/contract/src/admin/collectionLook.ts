import { z } from "zod"
import { catalogSortSchema } from "../shared/catalogSort"

// How a collection looks in lists and on its storefront page.

export const collectionLook = {
  /** `public_id` of a public library image; `null` removes it. */
  imageMediaId: z.string().trim().min(1).max(64).nullable().optional(),
  /** Order of the page until the visitor picks another; `default` is the order set by hand. */
  defaultSort: catalogSortSchema.optional(),
}

export const collectionLookOutput = {
  imageMediaId: z.string().nullable(),
  imageUrl: z.string().nullable(),
  defaultSort: catalogSortSchema,
}

export const collectionListItemSchema = z.object({
  publicId: z.string(),
  version: z.number().int(),
  parentId: z.string().nullable(),
  position: z.number().int(),
  name: z.string(),
  slug: z.string(),
  productCount: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})
