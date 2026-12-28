import { z } from "zod"
import { procedure } from "../shared/procedure"

const path = z.string().min(1).max(500)
const status = z.union([z.literal(301), z.literal(302)])

/** A manual/imported redirect for this storefront path: `{ to, status }` or 404. */
export const shopRedirect = procedure
  .input(z.object({ path }))
  .output(z.object({ to: z.string(), status }))

/**
 * Where the merchant sends visitors of an address, even one that shows a page. `also` is the other
 * form of the same address, with or without its section. `to: null` = nowhere, which can be cached.
 */
export const shopPageRedirect = procedure
  .input(z.object({ path, also: path.optional() }))
  .output(z.object({ to: z.string().nullable(), status }))
