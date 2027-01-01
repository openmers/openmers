import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { FIELD_TYPES, MEASURE_NAMES } from "../shared/fieldKinds"

// The shop's own fields on its records. Values live in each record's `customFields`, by key.

export const FIELD_ENTITIES = [
  "product",
  "variant",
  "collection",
  "customer",
  "order",
  "company",
  "page",
  "post",
] as const
/** A built-in kind of record, or a content type of the shop by its public id. */
export const fieldEntitySchema = z.union([
  z.enum(FIELD_ENTITIES),
  z.templateLiteral(["cty_", z.string().min(1).max(60)]),
])

export { FIELD_TYPES }
export const fieldTypeSchema = z.enum(FIELD_TYPES)

const id = z.string().min(1).max(64)
const name = z.string().trim().min(1).max(100)
const description = z.string().trim().max(500).nullable()
const rulesSchema = z.object({
  min: z.number().optional(),
  max: z.number().optional(),
  choices: z.array(z.string().trim().min(1).max(200)).max(200).optional(),
  to: z.string().max(64).optional(),
  measure: z.enum(MEASURE_NAMES).optional(),
  files: z.enum(["image", "video"]).optional(),
  pattern: z.string().max(200).optional(),
  precision: z.number().int().min(0).max(9).optional(),
  domains: z.array(z.string().trim().min(1).max(253)).max(50).optional(),
  fewest: z.number().int().min(1).max(100).optional(),
  most: z.number().int().min(1).max(100).optional(),
  filter: z.boolean().optional(),
  condition: z.boolean().optional(),
  categories: z.array(z.string().trim().min(1).max(200)).max(50).optional(),
})
const labelsSchema = z.record(z.string().min(1).max(16), z.string().max(100))

const RULES =
  "`rules.min`/`rules.max` limit a number's value, a text's length or a date (epoch ms); `rules.choices` are the only allowed texts of a `text` field; `rules.pattern` is a regular expression a `text` or `id` has to match in full; `rules.precision` the most decimals of a `decimal`; `rules.domains` the only sites a `url` or `link` may lead to; `rules.fewest`/`rules.most` the number of entries of a list. `rules.to` is required for a `reference`: product, variant, collection, page, post, file, customer, order, company, mixed or a content type id; `rules.files` limits a file to image or video. `rules.measure` is required for a `measurement`, such as temperature. Fields of products and variants only: `rules.filter` lets the product list be filtered by it (one value or a list), `rules.condition` lets automatic collections use it (one value; texts, numbers, ratings, yes or no, dates, colors, languages), and `rules.categories` shows it only on products of these product types or Google categories, with everything below them."

export const fieldDefinitionSchema = z.object({
  id: z.string(),
  entity: fieldEntitySchema,
  key: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  type: fieldTypeSchema,
  list: z.boolean(),
  translated: z.boolean(),
  rules: rulesSchema,
  public: z.boolean(),
  labels: z.record(z.string(), z.string()),
})

/** What a new custom field needs; exported so the form checks the same rules. */
export const fieldDefinitionInputSchema = z.object({
  entity: fieldEntitySchema,
  name,
  /** Missing means "make one from the name"; it cannot change later. */
  key: z
    .string()
    .regex(/^[a-z][a-z0-9_]{0,39}$/, "use small letters, digits and _")
    .optional(),
  type: fieldTypeSchema,
  description: description.optional(),
  list: z.boolean().optional().describe("Several values instead of one."),
  translated: z
    .boolean()
    .optional()
    .describe('Free texts only: the value is given per language, such as {"en": "…"}.'),
  rules: rulesSchema.optional().describe(RULES),
  public: z
    .boolean()
    .optional()
    .describe("Shown on the shop's page of the record; customers, orders and companies have none."),
  labels: labelsSchema.optional().describe("Language code → name shown in the shop."),
})

export const adminFieldDefinitions = {
  /** Every admin who can open a record needs its fields, whatever else they may see. */
  list: adminProcedure("session")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "List the shop's custom fields (key, type, rules) of its records. Values are written in a record's `customFields` by key; a measure is {value, unit}, money is {amount in the smallest unit, currency}, a link is {text, url}, a dateTime is epoch milliseconds, a language is its code, an id is unique among the records, a reference is the record's public id.",
      }),
    )
    .input(z.object({ entity: fieldEntitySchema.optional() }))
    .output(z.object({ items: z.array(fieldDefinitionSchema) })),
  create: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Add a custom field to a kind of record, such as Material on products. Its type and key cannot change later.",
      }),
    )
    .input(fieldDefinitionInputSchema)
    .output(z.object({ item: fieldDefinitionSchema })),
  update: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "write",
        summary: "Change a custom field's name, description, rules, shop names or visibility.",
      }),
    )
    .input(
      z.object({
        id,
        patch: z.object({
          name: name.optional(),
          description: description.optional(),
          rules: rulesSchema.optional().describe(`Replaces all rules. ${RULES}`),
          public: z.boolean().optional(),
          labels: labelsSchema.optional(),
        }),
      }),
    )
    .output(z.object({ item: fieldDefinitionSchema })),
  delete: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "Remove a custom field; values already written stay stored but are not shown.",
      }),
    )
    .input(z.object({ id }))
    .output(z.object({ ok: z.literal(true) })),
  order: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "write",
        summary: "Set the order custom fields of one kind of record are shown in.",
      }),
    )
    .input(z.object({ entity: fieldEntitySchema, ids: z.array(id).min(1).max(100) }))
    .output(z.object({ items: z.array(fieldDefinitionSchema) })),
}
