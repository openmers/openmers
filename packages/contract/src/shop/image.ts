import { z } from "zod"

/** Ready to render: `url` is the original, `srcset` the generated widths (null = single size). */
export const shopImage = z.object({
  url: z.string(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  srcset: z.string().nullable(),
  /** The file's own text; missing = use the record's name. */
  alt: z.string().optional(),
})
