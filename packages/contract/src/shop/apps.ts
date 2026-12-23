import { z } from "zod"
import { procedure } from "../shared/procedure"

// What the shop's own small apps show in the storefront; which ones there are is in `catalog.channelInfo`.

const app = z.string().min(1).max(40)

export const storefrontAppSchema = z.object({
  key: z.string(),
  /** At `/apps/<key>/<path>`; `title` by language code. */
  pages: z.array(z.object({ path: z.string(), title: z.record(z.string(), z.string()) })),
  /** It has a part for every product page. */
  product: z.boolean(),
})

export const shopApps = {
  /** Scripts of one view (`product`, or `page:` and its path) for the closed frame it is shown in. */
  code: procedure
    .input(z.object({ app, view: z.string().min(1).max(80) }))
    .output(z.object({ entry: z.string(), modules: z.record(z.string(), z.string()) })),
  /** Runs a function the app lists for visitors; it learns who the signed-in customer is, nothing else. */
  run: procedure
    .input(z.object({ app, run: z.string().min(1).max(40), input: z.unknown().optional() }))
    .output(z.object({ ok: z.boolean(), output: z.unknown(), message: z.string().nullable() })),
}
