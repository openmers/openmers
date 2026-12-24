import { z } from "zod"

/** Orders of a product list; `default` is the collection's own order. */
export const catalogSortSchema = z.enum([
  "default",
  "name",
  "newest",
  "price",
  "price_desc",
  "sales",
])
export type CatalogSort = z.infer<typeof catalogSortSchema>
