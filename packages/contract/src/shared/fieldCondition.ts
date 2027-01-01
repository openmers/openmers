import { z } from "zod"
import { CONDITION_OPS } from "./fieldUses"

/** A custom field inside a condition: `product:material`, or `variant:fabric`. */
export const conditionFieldSchema = z.templateLiteral([
  z.enum(["product", "variant"]),
  ":",
  z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
])

/** One filter of a list by a custom field. */
export const fieldConditionSchema = z.object({
  field: conditionFieldSchema,
  op: z.enum(CONDITION_OPS),
  value: z.string().trim().min(1).max(200),
})

export const CUSTOM_CONDITION =
  "A custom field is named `product:<key>` or `variant:<key>`. Its value is written as text: 12.5 for a number, true or false for yes or no, 2027-01-31 for a date, the public id for a reference. Texts take is, is_not, contains, not_contains and starts_with; numbers and dates is, is_not, less_than and more_than; choices, colors, languages and references is and is_not; yes or no takes is."
