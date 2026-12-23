import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { cursorInputSchema, pageSchema } from "../shared/pagination"

// Content the shop makes up itself: types (size chart, designer, ...) and their entries. A type's own
// fields are custom field definitions whose `entity` is the type's id.

const id = z.string().min(1).max(64)
const typeId = z.templateLiteral(["cty_", z.string().min(1).max(60)])
const name = z.string().trim().min(1).max(200)
const handle = z.string().trim().max(80)
const status = z.enum(["draft", "active"])
const customFields = z.record(z.string().max(40), z.unknown())

const typeSchema = z.object({
  id: typeId,
  handle: z.string(),
  name: z.string(),
  entries: z.number().int(),
})
const entrySchema = z.object({
  id: z.string(),
  typeId: z.string(),
  handle: z.string(),
  name: z.string(),
  status,
  customFields,
  version: z.number().int(),
  updatedAt: z.number().int(),
})
const ok = z.object({ ok: z.literal(true) })

export const adminContentTypes = {
  list: adminProcedure("pages:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "List the shop's own content types, such as size charts. Their fields: fieldDefinitions_list with entity = the type's id.",
      }),
    )
    .output(z.object({ items: z.array(typeSchema) })),
  create: adminProcedure("pages:write")
    .meta(
      agentTool({
        risk: "write",
        summary: "Create a content type; then add its fields with fieldDefinitions_create.",
      }),
    )
    .input(z.object({ name, handle: handle.optional() }))
    .output(z.object({ item: typeSchema })),
  update: adminProcedure("pages:write")
    .meta(agentTool({ risk: "write", summary: "Rename a content type." }))
    .input(z.object({ id: typeId, name }))
    .output(z.object({ item: typeSchema })),
  delete: adminProcedure("pages:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "Delete a content type that has no entries and that no custom field points at.",
      }),
    )
    .input(z.object({ id: typeId }))
    .output(ok),
}

export const adminContentEntries = {
  list: adminProcedure("pages:read")
    .meta(agentTool({ risk: "read", summary: "List entries of one content type, newest first." }))
    .input(cursorInputSchema.extend({ typeId, q: z.string().trim().max(100).optional() }))
    .output(pageSchema(entrySchema)),
  get: adminProcedure("pages:read")
    .meta(agentTool({ risk: "read", summary: "Read one content entry with its field values." }))
    .input(z.object({ id }))
    .output(z.object({ item: entrySchema })),
  create: adminProcedure("pages:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Add an entry to a content type. It shows in the shop where a custom field of type reference points at it, once active.",
      }),
    )
    .input(
      z.object({
        typeId,
        name,
        handle: handle.optional(),
        status: status.optional(),
        customFields: customFields.optional(),
      }),
    )
    .output(z.object({ item: entrySchema })),
  update: adminProcedure("pages:write")
    .meta(
      agentTool({ risk: "write", summary: "Change a content entry; customFields replaces all." }),
    )
    .input(
      z.object({
        id,
        version: z.number().int().min(0),
        patch: z.object({
          name: name.optional(),
          handle: handle.optional(),
          status: status.optional(),
          customFields: customFields.optional(),
        }),
      }),
    )
    .output(z.object({ item: entrySchema })),
  delete: adminProcedure("pages:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "Delete a content entry; pages that point at it stop showing it.",
      }),
    )
    .input(z.object({ id }))
    .output(ok),
}
