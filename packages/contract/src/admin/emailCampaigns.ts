import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { messageBlocksSchema, messageChannelSchema, whatsappNumber } from "../shared/messageBlocks"

// Admin marketing campaigns by e-mail, WhatsApp or Telegram: written as a draft, then sent in the background to every customer
// of the current sales channel who agreed to it, or to those of one customer group.

const campaignStatusSchema = z.enum(["draft", "scheduled", "queued", "sent", "stopped"])

export const campaignSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  channel: messageChannelSchema,
  subject: z.string(),
  previewText: z.string(),
  blocks: messageBlocksSchema,
  /** `queued`: on its way. */
  status: campaignStatusSchema,
  /** The only customer group that gets it (`name` null: deleted since); null for everybody who agreed. */
  group: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
  /** When a `scheduled` campaign goes out. */
  scheduledAt: z.number().int().nullable(),
  recipientCount: z.number().int(),
  pendingCount: z.number().int(),
  sentCount: z.number().int(),
  /** Unsubscribed or unreachable by the time their turn came. */
  skippedCount: z.number().int(),
  failedCount: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const campaignFields = {
  name: z.string().min(1).max(200),
  /** A mail needs one; WhatsApp and Telegram show none. */
  subject: z.string().max(200).optional(),
  /** Shown after the subject in the list of a mail program. */
  previewText: z.string().max(200).optional(),
  /** The shop's logo, address and unsubscribe link are added when it is sent. */
  blocks: messageBlocksSchema,
}
/** Public id of a manual or smart customer group; null for everybody who agreed. */
const audienceGroup = z.string().min(1).max(64).nullable()
const recipientsSchema = z.object({ count: z.number().int(), sample: z.array(z.string()) })
const refSchema = z.object({ publicId: z.string().min(1).max(64) })

export const adminCampaigns = {
  list: adminProcedure("customers:read")
    .meta(
      agentTool({
        risk: "read",
        summary: "List the shop's marketing e-mail campaigns with how many were sent.",
      }),
    )
    .input(z.object({ q: z.string().trim().max(100).optional() }))
    .output(z.object({ items: z.array(campaignSchema) })),
  get: adminProcedure("customers:read")
    .meta(agentTool({ risk: "read", summary: "Read one e-mail campaign and its delivery counts." }))
    .input(refSchema)
    .output(campaignSchema),
  create: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Write a marketing campaign for e-mail, WhatsApp or Telegram (`channel`) as a draft; nothing is sent. It is built from blocks without logo, address or unsubscribe link, which are added. `group` limits it to one customer group.",
      }),
    )
    .input(
      z.object({
        ...campaignFields,
        /** E-mail without it. */
        channel: messageChannelSchema.optional(),
        group: audienceGroup.optional(),
      }),
    )
    .output(campaignSchema),
  update: adminProcedure("customers:write")
    .meta(agentTool({ risk: "write", summary: "Change a draft e-mail campaign." }))
    .input(
      refSchema.extend({
        name: campaignFields.name.optional(),
        subject: campaignFields.subject,
        previewText: campaignFields.previewText,
        blocks: campaignFields.blocks.optional(),
        group: audienceGroup.optional(),
      }),
    )
    .output(campaignSchema),
  delete: adminProcedure("customers:write")
    .meta(agentTool({ risk: "destructive", summary: "Delete a draft e-mail campaign." }))
    .input(refSchema)
    .output(z.object({ ok: z.literal(true) })),
  duplicate: adminProcedure("customers:write")
    .meta(agentTool({ risk: "write", summary: "Copy an e-mail campaign as a new draft." }))
    .input(refSchema)
    .output(campaignSchema),
  preview: adminProcedure("customers:read")
    .meta(
      agentTool({
        risk: "read",
        summary: "How many customers would get the campaign now, and the first few of them.",
      }),
    )
    .input(refSchema)
    .output(recipientsSchema),
  audience: adminProcedure("customers:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "How many customers a marketing e-mail to a customer group (null: everybody who agreed) would reach now, and the first few of them.",
      }),
    )
    .input(z.object({ group: audienceGroup, channel: messageChannelSchema.optional() }))
    .output(recipientsSchema),
  testSend: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "external",
        summary:
          "Send the campaign to the signed-in admin only, to see how it looks; one on WhatsApp goes to `phone`, a number the admin named as their own, and one on Telegram to the tester chosen under Settings → Telegram.",
      }),
    )
    .input(refSchema.extend({ phone: whatsappNumber.optional() }))
    .output(z.object({ status: z.enum(["sent", "failed"]), error: z.string().optional() })),
  queue: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Send the campaign to its customers who agreed to marketing on its channel, now or at the time `at` (epoch ms). Mails already sent cannot be taken back.",
      }),
    )
    .input(refSchema.extend({ at: z.number().int().positive().optional() }))
    .output(z.object({ campaign: campaignSchema, queued: z.number().int() })),
  stop: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Stop a campaign on its way; whoever has not been mailed yet gets nothing. A scheduled one becomes a draft again.",
      }),
    )
    .input(refSchema)
    .output(campaignSchema),
}
