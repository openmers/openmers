import { z } from "zod"
import type { ConditionDef } from "../../types"

/** The delivery address is in one of these countries (ISO 3166-1 alpha-2); unknown until it is given. */
export const shipsTo: ConditionDef<{ countries: string[] }> = {
  code: "shipsTo",
  args: z.object({
    countries: z.array(z.string().regex(/^[A-Z]{2}$/, "use two-letter country codes")).min(1),
  }),
  check: (args, view) => args.countries.includes(view.cart.country ?? ""),
}
