import { z } from "zod"

/** One of the shop's own fields as the shop shows it; `value` depends on `type`. */
export const shownFieldSchema = z.object({
  key: z.string(),
  name: z.string(),
  type: z.string(),
  value: z.unknown(),
  /** The highest rating when it is not five. */
  outOf: z.number().optional(),
})
