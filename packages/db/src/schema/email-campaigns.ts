import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { messageChannels } from "./automations"
import { channels } from "./channels"
import { createdAt, publicId, updatedAt } from "./columns"

export const emailCampaignStatuses = ["draft", "queued", "sent"] as const

// Marketing e-mail campaigns: authored as drafts, then sent in the background, one
// outbox message per recipient of the campaign's sales channel.
export const emailCampaigns = sqliteTable(
  "email_campaigns",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    name: text("name").notNull(),
    subject: text("subject").notNull(),
    /** HTML of a campaign written before `blocks`; the newer ones hold a space here. */
    body: text("body").notNull(),
    /** `MessageBlock[]` of the contract. */
    blocks: text("blocks", { mode: "json" }).$type<unknown[]>(),
    /** What it is sent with. */
    channel: text("message_channel", { enum: messageChannels }).notNull().default("email"),
    previewText: text("preview_text").notNull().default(""),
    status: text("status", { enum: emailCampaignStatuses }).notNull().default("draft"),
    /** The shop that sends it; only its customers get it. */
    channelId: integer("channel_id").references(() => channels.id),
    /** Only members of this customer group get it; without one, everybody who agreed. No foreign key:
     * a sent campaign must not hold a group back, and one whose group is gone reaches nobody. */
    groupId: integer("group_id"),
    /** Set when it was queued for a later time. */
    scheduledAt: integer("scheduled_at"),
    recipientCount: integer("recipient_count").notNull().default(0),
    /** Recipients handed to the outbox so far, and the last customer id among them. */
    queuedCount: integer("queued_count").notNull().default(0),
    queuedTo: integer("queued_to").notNull().default(0),
    sentCount: integer("sent_count").notNull().default(0),
    /** No longer reachable when their turn came: unsubscribed, bounced, erased. */
    skippedCount: integer("skipped_count").notNull().default(0),
    /** An admin stopped it: whoever was not mailed by then gets nothing. */
    stoppedAt: integer("stopped_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("email_campaigns_public_id_uq").on(t.publicId),
    index("email_campaigns_status_idx").on(t.status),
    index("email_campaigns_channel_idx").on(t.channelId, t.createdAt),
    check("email_campaigns_status_ck", sql`${t.status} IN ('draft', 'queued', 'sent')`),
    check("email_campaigns_name_ck", sql`length(${t.name}) > 0`),
    check("email_campaigns_subject_ck", sql`length(${t.subject}) > 0`),
    check("email_campaigns_body_ck", sql`length(${t.body}) > 0`),
  ],
)
