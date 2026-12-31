import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { adminMailService, mailServiceSummarySchema } from "./mailService"

// Admin notification screen (15-bildirimler): type registry lives in code, so the codes are fixed
// here too. Templates are for e-mail; the SMS texts are fixed.

const notificationTypeSchema = z.enum([
  "order_placed",
  "order_cancelled",
  "order_shipped",
  "order_ready",
  "order_delivered",
  "order_link",
  "return_approved",
  "return_rejected",
  "payment_pending",
  "payment_due",
  "bank_transfer",
  "new_order_admin",
  "order_cancelled_admin",
  "return_requested_admin",
  "transfer_waiting_admin",
  "warehouse_order",
  "warehouse_order_cancelled",
  "password_reset",
  "verification_email",
  "email_confirm",
  "refund_settled",
  "refund_failed_admin",
  "store_app_failing_admin",
  "export_ready",
  "admin_invite",
  "admin_password_reset",
  "admin_email_changed",
  "review_pending_admin",
  "low_stock_admin",
  "blog_comment_admin",
  "cart_reminder",
  "draft_order",
  "gift_card",
  "offer_code",
  "back_in_stock",
  "alert_admin",
  "company_approved",
  "company_rejected",
  "company_approval_requested",
  "company_approval_decided",
  "app_message",
])
/** A language of the shop, also one Openmers has no texts of its own in. */
const langSchema = z
  .string()
  .max(10)
  .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)

const templateTarget = z.object({ type: notificationTypeSchema, lang: langSchema })
const templateContent = z.object({
  subject: z.string().max(100_000),
  html: z.string().max(100_000),
})
const templateDraft = templateTarget.extend({
  subject: z.string().max(100_000).optional(),
  html: z.string().max(100_000).optional(),
})
const ok = z.literal(true)

/** Every type × language for the request channel, plus whether a provider can send at all. */
export const adminNotificationsList = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List notification types, languages, enabled state and stored templates.",
    }),
  )
  .output(
    z.object({
      emailConfigured: z.boolean(),
      /** Address the shop's e-mail goes out from; `null` while nothing can send. */
      sender: z.string().nullable(),
      /** Get the shop's own mails besides the owners. */
      staffEmails: z.array(z.string()),
      smsConfigured: z.boolean(),
      /** Outside service set up in the shop: `active` sends all mail, `tried` took a test and can be used. */
      service: z.object({
        active: mailServiceSummarySchema.nullable(),
        tried: mailServiceSummarySchema.nullable(),
      }),
      items: z.array(
        z.object({
          type: notificationTypeSchema,
          lang: langSchema,
          channel: z.literal("email"),
          enabled: z.boolean(),
          templateStored: z.boolean(),
        }),
      ),
      /** Messages to the buyer's phone. */
      sms: z.array(
        z.object({
          type: z.enum(["order_placed", "order_shipped", "order_ready", "order_delivered"]),
          enabled: z.boolean(),
          /** The text in each language of the shop. */
          sample: z.record(z.string(), z.string()),
        }),
      ),
    }),
  )

export const adminNotificationsTemplateGet = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "Read one effective notification template with its default and variables.",
    }),
  )
  .input(templateTarget)
  .output(
    z.object({
      subject: z.string(),
      html: z.string(),
      default: z.object({ subject: z.string(), html: z.string() }),
      customized: z.boolean(),
      variables: z.array(z.string()),
    }),
  )

export const adminNotificationsTemplateSave = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Save a notification template after it renders against the type's sample data.",
    }),
  )
  .input(templateTarget.extend(templateContent.shape))
  .output(z.object({ ok }))

export const adminNotificationsTemplateReset = adminProcedure("settings:write")
  .meta(
    agentTool({ risk: "write", summary: "Drop a stored template and use the built-in default." }),
  )
  .input(templateTarget)
  .output(z.object({ ok }))

export const adminNotificationsPreview = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "Render an unsaved or effective template with sample data; stores nothing.",
    }),
  )
  .input(templateDraft)
  .output(z.object({ subject: z.string(), html: z.string() }))

export const adminNotificationsTestSend = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "external",
      summary: "Send the template as a test e-mail to the signed-in admin only.",
    }),
  )
  .input(templateDraft)
  .output(
    z.object({
      status: z.enum(["sent", "skipped_no_provider", "failed"]),
      error: z.string().optional(),
    }),
  )

export const adminNotificationsSettingsUpdate = adminProcedure("settings:write")
  .meta(agentTool({ risk: "write", summary: "Enable or disable a notification type." }))
  .input(
    z.object({
      type: notificationTypeSchema,
      enabled: z.boolean(),
      channel: z
        .enum(["email", "sms"])
        .optional()
        .describe(
          "Default email. By SMS go only order_placed, order_shipped, order_ready, order_delivered.",
        ),
    }),
  )
  .output(z.object({ enabled: z.boolean() }))

export const adminNotificationsStaffUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Replace the extra addresses that get the shop's own mails (new order, cancelled order, return request…); owners always get them.",
    }),
  )
  .input(z.object({ emails: z.array(z.email().max(254)).max(10) }))
  .output(z.object({ emails: z.array(z.string()) }))

export const adminNotifications = {
  list: adminNotificationsList,
  templates: {
    get: adminNotificationsTemplateGet,
    save: adminNotificationsTemplateSave,
    reset: adminNotificationsTemplateReset,
  },
  preview: adminNotificationsPreview,
  testSend: adminNotificationsTestSend,
  service: adminMailService,
  settings: {
    update: adminNotificationsSettingsUpdate,
    staff: adminNotificationsStaffUpdate,
  },
}

export type AdminNotificationsType = z.infer<typeof notificationTypeSchema>
