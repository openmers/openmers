import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { adminUsers } from "./admin-auth"
import { agentSessions } from "./agent"
import { channels } from "./channels"
import { createdAt, publicId, updatedAt } from "./columns"

export const agentCategories = [
  "Storefront",
  "Content",
  "Email",
  "Growth",
  "Operations",
  "Reports",
  "Research",
  "Support",
] as const

export const agentSources = ["template", "custom"] as const

export const agentTriggerKinds = ["schedule", "event", "manual"] as const

export const agentRunTriggers = ["manual", "schedule", "event"] as const

export const agentRunStatuses = ["running", "done", "failed", "awaiting_approval"] as const

export const agents = sqliteTable(
  "agents",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    name: text("name").notNull(),
    category: text("category", { enum: agentCategories }).notNull(),
    source: text("source", { enum: agentSources }).notNull(),
    templateKey: text("template_key"),
    triggerKind: text("trigger_kind", { enum: agentTriggerKinds }).notNull(),
    cron: text("cron"),
    event: text("event"),
    instructions: text("instructions").notNull(),
    allowedTools: text("allowed_tools", { mode: "json" }).$type<string[]>().notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    createdBy: integer("created_by")
      .notNull()
      .references(() => adminUsers.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("agents_public_id_uq").on(t.publicId),
    index("agents_channel_idx").on(t.channelId, t.createdAt),
    check(
      "agents_category_ck",
      sql`${t.category} IN ('Storefront', 'Content', 'Email', 'Growth', 'Operations', 'Reports', 'Research', 'Support')`,
    ),
    check("agents_source_ck", sql`${t.source} IN ('template', 'custom')`),
    check("agents_trigger_kind_ck", sql`${t.triggerKind} IN ('schedule', 'event', 'manual')`),
    check(
      "agents_instructions_length_ck",
      sql`length(${t.instructions}) >= 1 AND length(${t.instructions}) <= 4000`,
    ),
    check("agents_allowed_tools_ck", sql`json_type(${t.allowedTools}) = 'array'`),
    check(
      "agents_trigger_fields_ck",
      sql`(${t.triggerKind} = 'schedule' AND ${t.cron} IS NOT NULL AND ${t.event} IS NULL) OR (${t.triggerKind} = 'event' AND ${t.event} IS NOT NULL AND ${t.cron} IS NULL) OR (${t.triggerKind} = 'manual' AND ${t.cron} IS NULL AND ${t.event} IS NULL)`,
    ),
  ],
)

export const agentRuns = sqliteTable(
  "agent_runs",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    agentId: integer("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    trigger: text("trigger", { enum: agentRunTriggers }).notNull(),
    periodKey: text("period_key"),
    status: text("status", { enum: agentRunStatuses }).notNull(),
    sessionId: integer("session_id").references(() => agentSessions.id),
    summary: text("summary"),
    startedAt: integer("started_at").notNull(),
    finishedAt: integer("finished_at"),
  },
  (t) => [
    uniqueIndex("agent_runs_public_id_uq").on(t.publicId),
    index("agent_runs_agent_idx").on(t.agentId, t.startedAt),
    uniqueIndex("agent_runs_agent_period_uq")
      .on(t.agentId, t.periodKey)
      .where(sql`${t.periodKey} IS NOT NULL`),
    check("agent_runs_trigger_ck", sql`${t.trigger} IN ('manual', 'schedule', 'event')`),
    check(
      "agent_runs_status_ck",
      sql`${t.status} IN ('running', 'done', 'failed', 'awaiting_approval')`,
    ),
  ],
)
