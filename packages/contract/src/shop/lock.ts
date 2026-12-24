import { z } from "zod"
import { procedure } from "../shared/procedure"

/** A closed shop: the password gives the visitor a pass, which the storefront keeps in a cookie. */
export const shopLock = {
  open: procedure
    .input(z.object({ password: z.string().min(1).max(100) }))
    .output(z.object({ pass: z.string().nullable() })),
  check: procedure
    .input(z.object({ pass: z.string().min(1).max(200) }))
    .output(z.object({ ok: z.boolean() })),
}
