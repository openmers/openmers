import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const id = z.string().min(1).max(64)
const ok = z.literal(true)
const noteId = z.number().int().positive()
const noteBody = z.string().trim().min(1).max(5000)

export const customerNoteSchema = z.object({
  id: noteId,
  body: z.string(),
  pinned: z.boolean(),
  authorId: z.number().int(),
  authorName: z.string(),
  createdAt: z.number().int(),
  editedAt: z.number().int().nullable(),
  /** Author + 15-minute window, resolved per request so the panel only offers a valid edit. */
  editable: z.boolean(),
})

export const adminCustomersNotesList = adminProcedure("customers:read")
  .meta(agentTool({ risk: "read", summary: "List a customer's internal notes, pinned first." }))
  .input(z.object({ customerId: id }))
  .output(z.object({ items: z.array(customerNoteSchema) }))

export const adminCustomersNotesAdd = adminProcedure("customers:write")
  .meta(agentTool({ risk: "write", summary: "Add an internal note to a customer." }))
  .input(z.object({ customerId: id, body: noteBody }))
  .output(z.object({ note: customerNoteSchema }))

export const adminCustomersNotesUpdate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Edit an internal note (author only, within 15 minutes).",
    }),
  )
  .input(z.object({ customerId: id, id: noteId, body: noteBody }))
  .output(z.object({ note: customerNoteSchema }))

export const adminCustomersNotesDelete = adminProcedure("customers:write")
  .meta(agentTool({ risk: "write", summary: "Delete an internal customer note." }))
  .input(z.object({ customerId: id, id: noteId }))
  .output(z.object({ ok }))

export const adminCustomersNotesPin = adminProcedure("customers:write")
  .meta(
    agentTool({ risk: "write", summary: "Toggle whether an internal customer note is pinned." }),
  )
  .input(z.object({ customerId: id, id: noteId }))
  .output(z.object({ note: customerNoteSchema }))

export const adminCustomersNotes = {
  list: adminCustomersNotesList,
  add: adminCustomersNotesAdd,
  update: adminCustomersNotesUpdate,
  delete: adminCustomersNotesDelete,
  pin: adminCustomersNotesPin,
}
