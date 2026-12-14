import { z } from "zod"

/**
 * Rule-based membership: products (per variant, product values included) carrying all or any of the
 * selected facet values. Members are kept up to date by background jobs; manual edits are refused.
 */
export const collectionRuleSchema = z.object({
  match: z.enum(["all", "any"]),
  values: z
    .array(
      z.object({
        facetCode: z.string().trim().min(1).max(100),
        code: z.string().trim().min(1).max(100),
      }),
    )
    .min(1)
    .max(40),
})

/** Stored rule; values deleted since the rule was saved are dropped, so the list may be empty. */
export const collectionRuleOutputSchema = z.object({
  match: z.enum(["all", "any"]),
  values: z.array(z.object({ facetCode: z.string(), code: z.string() })),
})

const collectionFilterOpSchema = z.object({
  code: z.string(),
  args: z.record(z.string(), z.unknown()),
})

export const inheritedFilterGroupSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  filters: z.array(collectionFilterOpSchema),
})
