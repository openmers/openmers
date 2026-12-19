import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Admin marketing e-mail campaigns: draft authoring plus queueing one outbox message per recipient
// with granted marketing consent. Sending itself is not implemented yet.

const campaignStatusSchema = z.enum(["draft", "queued", "sent"])

export const campaignSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  subject: z.string(),
  body: z.string(),
  status: campaignStatusSchema,
  recipientCount: z.number().int(),
  pendingCount: z.number().int(),
  sentCount: z.number().int(),
  failedCount: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const campaignFields = {
  name: z.string().min(1).max(200),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(100_000),
}

export const adminCampaignsList = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List marketing email campaigns, newest first, with delivery outbox counts (pending, sent, failed); optionally filter by text in the name or subject.",
    }),
  )
  .input(z.object({ q: z.string().trim().max(100).optional() }))
  .output(z.object({ items: z.array(campaignSchema) }))

export const adminCampaignsGet = adminProcedure("customers:read")
  .meta(agentTool({ risk: "read", summary: "Read one marketing email campaign." }))
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(campaignSchema)

export const adminCampaignsCreate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Create a draft marketing email campaign with name, subject and body.",
    }),
  )
  .input(z.object(campaignFields))
  .output(campaignSchema)

export const adminCampaignsUpdate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Update a draft marketing email campaign's name, subject or body.",
    }),
  )
  .input(
    z.object({
      publicId: z.string().min(1).max(64),
      name: campaignFields.name.optional(),
      subject: campaignFields.subject.optional(),
      body: campaignFields.body.optional(),
    }),
  )
  .output(campaignSchema)

export const adminCampaignsDelete = adminProcedure("customers:write")
  .meta(agentTool({ risk: "destructive", summary: "Delete a draft marketing email campaign." }))
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(z.object({ ok: z.literal(true) }))

export const adminCampaignsQueue = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Queue a draft campaign: one outbox message per consented recipient. Needs approval.",
    }),
  )
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(z.object({ campaign: campaignSchema, queued: z.number().int() }))

export const adminCampaignsDuplicate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Copy a campaign as a new draft with the same subject and body.",
    }),
  )
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(campaignSchema)

export const adminCampaignsPreview = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Preview how many customers would receive a campaign and up to 10 sample addresses, using the queueing rule.",
    }),
  )
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(z.object({ count: z.number().int(), sample: z.array(z.string()) }))

export const adminCampaigns = {
  list: adminCampaignsList,
  get: adminCampaignsGet,
  create: adminCampaignsCreate,
  update: adminCampaignsUpdate,
  delete: adminCampaignsDelete,
  duplicate: adminCampaignsDuplicate,
  queue: adminCampaignsQueue,
  preview: adminCampaignsPreview,
}
