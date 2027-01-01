import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"

const screen = z.enum(["products", "orders", "customers", "stock"])
const view = {
  name: z.string().trim().min(1).max(60),
  /** The list's own filter values, by the name the screen gives them. */
  filters: z
    .record(z.string().max(40), z.string().max(4000))
    .refine((value) => Object.keys(value).length <= 20, { message: "at most 20 filters" }),
  hidden: z.array(z.string().max(40)).max(40),
}

/** `admin.savedViews.*`: the signed-in admin's own filters and columns for a list. */
export const adminSavedViews = {
  list: adminProcedure("session")
    .input(z.object({ screen }))
    .output(z.object({ items: z.array(z.object({ id: z.string(), ...view })) })),
  create: adminProcedure("session")
    .input(z.object({ screen, ...view }))
    .output(z.object({ id: z.string() })),
  delete: adminProcedure("session")
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(z.object({ ok: z.literal(true) })),
}
