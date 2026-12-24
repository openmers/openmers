import { sql } from "drizzle-orm"
import { check, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { channels } from "./channels"
import { createdAt, updatedAt } from "./columns"
import { customers } from "./customers"

export const emailAutomationKinds = ["welcome", "first_order", "second_order", "win_back"] as const

// Marketing e-mails that go out by themselves after something a customer did. A row exists once the
// shop changed or turned on one of the kinds; until then the built-in text applies.
export const emailAutomations = sqliteTable(
  "email_automations",
  {
    id: integer("id").primaryKey(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    kind: text("kind", { enum: emailAutomationKinds }).notNull(),
    /** Null while off. Nobody whose turn came before it gets a mail. */
    enabledAt: integer("enabled_at"),
    delayHours: integer("delay_hours").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    sentCount: integer("sent_count").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("email_automations_channel_kind_uq").on(t.channelId, t.kind),
    check(
      "email_automations_kind_ck",
      sql`${t.kind} IN ('welcome', 'first_order', 'second_order', 'win_back')`,
    ),
    check("email_automations_delay_ck", sql`${t.delayHours} >= 0`),
  ],
)

// Who was handed a mail, so nobody gets the same one twice.
export const emailAutomationSends = sqliteTable(
  "email_automation_sends",
  {
    automationId: integer("automation_id")
      .notNull()
      .references(() => emailAutomations.id),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    /** 0: once ever. Otherwise the time of the order it answers, so a later one may count again. */
    anchor: integer("anchor").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({
      name: "email_automation_sends_pk",
      columns: [t.automationId, t.customerId, t.anchor],
    }),
  ],
)
