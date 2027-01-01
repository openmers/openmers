import { z } from "zod"
import { CUSTOM_CONDITION, conditionFieldSchema } from "../shared/fieldCondition"
import { CONDITION_OPS } from "../shared/fieldUses"

/** What a condition compares; `price` is the single-unit price in the main channel's base list. */
export const COLLECTION_CONDITION_FIELDS = [
  "name",
  "vendor",
  "type",
  "tag",
  "sku",
  "price",
] as const

const conditionSchema = z
  .object({
    field: z.union([z.enum(COLLECTION_CONDITION_FIELDS), conditionFieldSchema]),
    op: z.enum(CONDITION_OPS),
    value: z.string().trim().min(1).max(200),
  })
  .refine(
    ({ field, op }) =>
      // what a custom field can be compared with depends on its type
      field.includes(":") || (field === "price") === (op === "less_than" || op === "more_than"),
    { message: "a price is less_than or more_than; other fields are not", path: ["op"] },
  )
  .refine(({ field, value }) => field !== "price" || /^\d+$/.test(value), {
    message: "give the price in minor units",
    path: ["value"],
  })

/**
 * Rule-based membership: products (per variant, product values included) that have all or any of the
 * facet values and conditions. Members are kept up to date by background jobs; manual edits are refused.
 */
export const collectionRuleSchema = z
  .object({
    match: z.enum(["all", "any"]),
    values: z
      .array(
        z.object({
          facetCode: z.string().trim().min(1).max(100),
          code: z.string().trim().min(1).max(100),
        }),
      )
      .max(40),
    conditions: z
      .array(conditionSchema)
      .max(20)
      .optional()
      .describe(
        `Compare name, vendor, type, tag, sku or price (minor units), or a custom field whose \`rules.condition\` is on; letter case is ignored. ${CUSTOM_CONDITION}`,
      ),
  })
  .refine((rule) => rule.values.length + (rule.conditions?.length ?? 0) > 0, {
    message: "add a facet value or a condition",
  })

/** Stored rule; values deleted since the rule was saved are dropped, so the list may be empty. */
export const collectionRuleOutputSchema = z.object({
  match: z.enum(["all", "any"]),
  values: z.array(z.object({ facetCode: z.string(), code: z.string() })),
  conditions: z.array(conditionSchema),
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
