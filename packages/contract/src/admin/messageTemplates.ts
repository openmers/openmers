import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { messageBlocksSchema, messageChannelSchema } from "../shared/messageBlocks"
import { whatsappApprovalSchema } from "./whatsapp"

// Messages the shop keeps in the current sales channel to start campaigns and automations from.
// Using one copies it: a later change of the template leaves the messages made from it as they are.

const fields = {
  name: z.string().trim().min(1).max(120),
  channel: messageChannelSchema,
  subject: z.string().max(200),
  /** Shown after the subject in the list of a mail program. */
  previewText: z.string().max(200),
  blocks: messageBlocksSchema,
}

export const messageTemplateSchema = z.object({
  id: z.string(),
  ...fields,
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const refSchema = z.object({ id: z.string().min(1).max(64) })

export const adminMessageTemplates = {
  list: adminProcedure("customers:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "List the message templates the shop made. Copy the subject, previewText and blocks of one into a campaign or a message of an automation to use it.",
      }),
    )
    .output(
      z.object({
        items: z.array(messageTemplateSchema),
        /** The shop has a WhatsApp number, so messages can go there too. */
        whatsapp: z.boolean(),
        /** An app sends SMS, so messages can go out that way too. */
        sms: z.boolean(),
      }),
    ),
  get: adminProcedure("customers:read")
    .meta(agentTool({ risk: "read", summary: "Read one message template." }))
    .input(refSchema)
    .output(messageTemplateSchema),
  create: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "write",
        summary: "Keep a message as a template for campaigns and automations; nothing is sent.",
      }),
    )
    .input(z.object(fields))
    .output(messageTemplateSchema),
  update: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "write",
        summary: "Change a message template; messages already made from it stay as they are.",
      }),
    )
    .input(refSchema.extend(z.object(fields).omit({ channel: true }).partial().shape))
    .output(messageTemplateSchema),
  duplicate: adminProcedure("customers:write")
    .meta(agentTool({ risk: "write", summary: "Copy a message template." }))
    .input(refSchema)
    .output(messageTemplateSchema),
  delete: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "Delete a message template; messages made from it stay.",
      }),
    )
    .input(refSchema)
    .output(z.object({ ok: z.literal(true) })),
  /** Parts inside the shop's e-mail layout, or as a chat message, for a look while they are written. */
  render: adminProcedure("customers:read")
    .input(z.object({ blocks: messageBlocksSchema, channel: messageChannelSchema.optional() }))
    .output(
      z.object({
        html: z.string(),
        /** For WhatsApp: one text with at most one picture and two buttons. */
        chat: z
          .object({
            text: z.string(),
            /** How to get no more messages. */
            footer: z.string(),
            image: z.string().nullable(),
            buttons: z.array(z.string()),
            /** What WhatsApp would refuse about it. */
            problem: z.string().nullable(),
            approval: whatsappApprovalSchema,
          })
          .nullable(),
        /** For an SMS: the text with its links written out, and how many messages it is charged as. */
        sms: z
          .object({ text: z.string(), count: z.number().int(), problem: z.string().nullable() })
          .nullable(),
      }),
    ),
}
