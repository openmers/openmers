import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Printed documents a shop can change: the built-in ones by their kind, its own by their id.

const id = z.string().min(1).max(64)
const ref = z.object({ id })

export const pickListFieldSchema = z.enum([
  "shelf",
  "image",
  "name",
  "sku",
  "quantity",
  "orders",
  "tags",
])

const name = z.string().trim().min(1).max(100)
const html = z.string().max(100_000).describe("HTML body with {{ variables }}, {{#if}}, {{#each}}.")
const fields = z
  .array(pickListFieldSchema)
  .max(20)
  .describe("Columns of the pick list, in order; name and quantity are needed.")

const summarySchema = z.object({
  id: z.string(),
  kind: z.enum(["pick_list", "packing_slip", "order_summary", "delivery_note", "custom"]),
  /** Only for one the shop added. */
  name: z.string().nullable(),
  /** Whether a built-in one was changed. */
  customized: z.boolean(),
  updatedAt: z.number().int().nullable(),
})

const viewSchema = summarySchema.extend({
  html: z.string().nullable(),
  fields: z.array(pickListFieldSchema).nullable(),
  variables: z.array(z.string()),
})

export const adminDocumentTemplates = {
  list: adminProcedure("orders:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "List the printed documents of the shop: pick list, packing slip, order summary, delivery note and its own.",
      }),
    )
    .input(z.object({}))
    .output(z.object({ items: z.array(summarySchema) })),
  get: adminProcedure("orders:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "Read a printed document's HTML and the variables it can use, or the pick list's columns.",
      }),
    )
    .input(ref)
    .output(viewSchema),
  create: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Add a printed document of the shop's own; it can be printed from every order. Read a built-in one first and start from its HTML.",
      }),
    )
    .input(z.object({ name, html }))
    .output(viewSchema),
  update: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Change a printed document: html (and name for the shop's own), or fields for the pick list. Keep the {{ label.* }} variables, they follow the order's language.",
      }),
    )
    .input(ref.extend({ name: name.optional(), html: html.optional(), fields: fields.optional() }))
    .output(viewSchema),
  delete: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Delete a printed document the shop added, or take a built-in one back to its first form.",
      }),
    )
    .input(ref)
    .output(z.object({ ok: z.literal(true) })),
  preview: adminProcedure("orders:read")
    .meta(
      agentTool({
        risk: "read",
        summary: "Print html or pick list fields with a sample order, without saving them.",
      }),
    )
    .input(z.union([z.object({ html }), z.object({ fields })]))
    .output(z.object({ html: z.string() })),
}
