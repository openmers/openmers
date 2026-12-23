import { z } from "zod"

/** One of the shop's own fields as the shop shows it; `value` depends on `type`. */
export const shownFieldSchema = z.object({
  key: z.string(),
  name: z.string(),
  type: z.string(),
  value: z.unknown(),
})
