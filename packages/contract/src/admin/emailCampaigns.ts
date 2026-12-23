import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Admin marketing e-mail campaigns: written as a draft, then sent in the background to every customer
// of the current sales channel who agreed to marketing mail.

const campaignStatusSchema = z.enum(["draft", "queued", "sent", "stopped"])

export const campaignSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  subject: z.string(),
  body: z.string(),
  /** `queued`: on its way. */
  status: campaignStatusSchema,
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
  subject: z.string().min(1).max(200),
  /** HTML; the shop's logo, address and unsubscribe link are added when it is sent. */
  body: z.string().min(1).max(100_000),
}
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
          "Write a marketing e-mail campaign as a draft; nothing is sent. `body` is simple HTML without logo, address or unsubscribe link, which are added.",
      }),
    )
    .input(z.object(campaignFields))
    .output(campaignSchema),
  update: adminProcedure("customers:write")
    .meta(agentTool({ risk: "write", summary: "Change a draft e-mail campaign." }))
    .input(
      refSchema.extend({
        name: campaignFields.name.optional(),
        subject: campaignFields.subject.optional(),
        body: campaignFields.body.optional(),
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
    .output(z.object({ count: z.number().int(), sample: z.array(z.string()) })),
  testSend: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "external",
        summary: "Send the campaign to the signed-in admin only, to see how it looks.",
      }),
    )
    .input(refSchema)
    .output(z.object({ status: z.enum(["sent", "failed"]), error: z.string().optional() })),
  queue: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Send the campaign to every customer of this shop who agreed to marketing e-mail. Mails already sent cannot be taken back.",
      }),
    )
    .input(refSchema)
    .output(z.object({ campaign: campaignSchema, queued: z.number().int() })),
  stop: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "write",
        summary: "Stop a campaign on its way; whoever has not been mailed yet gets nothing.",
      }),
    )
    .input(refSchema)
    .output(campaignSchema),
}
