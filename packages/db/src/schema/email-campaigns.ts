import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { createdAt, publicId, updatedAt } from "./columns"

export const emailCampaignStatuses = ["draft", "queued", "sent"] as const

// Marketing e-mail campaigns: authored as drafts, then queued as one outbox message per recipient.
export const emailCampaigns = sqliteTable(
  "email_campaigns",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    name: text("name").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    status: text("status", { enum: emailCampaignStatuses }).notNull().default("draft"),
    recipientCount: integer("recipient_count").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("email_campaigns_public_id_uq").on(t.publicId),
    index("email_campaigns_status_idx").on(t.status),
    check("email_campaigns_status_ck", sql`${t.status} IN ('draft', 'queued', 'sent')`),
    check("email_campaigns_name_ck", sql`length(${t.name}) > 0`),
    check("email_campaigns_subject_ck", sql`length(${t.subject}) > 0`),
    check("email_campaigns_body_ck", sql`length(${t.body}) > 0`),
  ],
)
