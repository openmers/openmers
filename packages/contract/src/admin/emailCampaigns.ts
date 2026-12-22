import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"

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
  .input(z.object({ q: z.string().trim().max(100).optional() }))
  .output(z.object({ items: z.array(campaignSchema) }))

export const adminCampaignsGet = adminProcedure("customers:read")
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(campaignSchema)

export const adminCampaignsCreate = adminProcedure("customers:write")
  .input(z.object(campaignFields))
  .output(campaignSchema)

export const adminCampaignsUpdate = adminProcedure("customers:write")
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
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(z.object({ ok: z.literal(true) }))

export const adminCampaignsQueue = adminProcedure("customers:write")
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(z.object({ campaign: campaignSchema, queued: z.number().int() }))

export const adminCampaignsDuplicate = adminProcedure("customers:write")
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(campaignSchema)

export const adminCampaignsPreview = adminProcedure("customers:read")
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
