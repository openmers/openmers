import { z } from "zod"
import { APP_PLACES } from "../shared/appPlaces"
import { procedure } from "../shared/procedure"
import { shopImage } from "./image"

// What the shop's own small apps show in the storefront; which ones there are is in `catalog.channelInfo`.

const app = z.string().min(1).max(40)

export const storefrontAppSchema = z.object({
  key: z.string(),
  /** At `/apps/<key>/<path>`; `title` by language code. */
  pages: z.array(z.object({ path: z.string(), title: z.record(z.string(), z.string()) })),
  /** Pages of the shop where it has a part; with `cart` its views may put items into the cart. */
  places: z.array(z.enum(APP_PLACES)),
  /** Same as `places` having `product`; kept for clients from before there were places. */
  product: z.boolean(),
  /** Of the live version; goes into the address of its scripts, so that they can be kept for good. */
  version: z.number().int(),
  /** View → function to run for it at once, while its scripts are on their way. */
  loads: z.record(z.string(), z.string()),
})

export const shopApps = {
  /** Scripts of one view (one of `places`, or `page:` and its path) ; the storefront runs them apart from its pages. */
  code: procedure.input(z.object({ app, view: z.string().min(1).max(80) })).output(
    z.object({
      entry: z.string(),
      modules: z.record(z.string(), z.string()),
      version: z.number().int(),
    }),
  ),
  /** Variants as the visitor's shop shows them now, in the order asked; those no longer sold are left out. */
  items: procedure
    .input(z.object({ variants: z.array(z.string().min(1).max(64)).min(1).max(50) }))
    .output(
      z.object({
        items: z.array(
          z.object({
            variant: z.string(),
            slug: z.string(),
            name: z.string(),
            /** Chosen option values, e.g. `Red / M`. */
            options: z.string(),
            price: z.number().int().nullable(),
            /** Price before the discount; `null` when it is not reduced. */
            was: z.number().int().nullable(),
            currency: z.string(),
            stockBucket: z.enum(["out", "low", "in_stock"]),
            image: shopImage.nullable(),
          }),
        ),
      }),
    ),
  /**
   * The first picture of a view, so that it is in the page the storefront sends. `tree` is `null` when the server could
   * not draw it: the browser does. `loaded` is what the view's `load` function answered, `problem` why it did not.
   */
  view: procedure
    .input(
      z.object({
        app,
        view: z.string().min(1).max(80),
        props: z.record(z.string(), z.unknown()),
      }),
    )
    .output(
      z.object({
        tree: z.array(z.unknown()).nullable(),
        loaded: z.unknown(),
        problem: z.string().nullable(),
      }),
    ),
  /** Runs a function the app lists for visitors; it learns who the signed-in customer is, nothing else. */
  run: procedure
    .input(z.object({ app, run: z.string().min(1).max(40), input: z.unknown().optional() }))
    .output(z.object({ ok: z.boolean(), output: z.unknown(), message: z.string().nullable() })),
}
