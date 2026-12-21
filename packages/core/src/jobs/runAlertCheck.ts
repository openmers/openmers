// Alert check job: builds the metric snapshot from data the database already holds (outbox dead
// rows and the oldest pending outbox age), evaluates the symptom rules and queues one e-mail per
// firing rule to active global admins through the notify/outbox path. A rule with no data source is
// left out of the snapshot and never fires. The source id is scoped to the UTC day and the rule
// code, so the same rule sends at most one e-mail a day even when a previous alert e-mail is dead.
import { adminRoleAssignments, adminUsers, outbox } from "@openmers/db"
import { and, eq, isNull, sql } from "drizzle-orm"
import { buildAlertAdminData, buildNotifyStatements } from "../features/notify"
import { type AlertMetrics, DEFAULT_ALERT_RULES, evaluateAlerts } from "../features/observability"
import type { Platform } from "../platform"

/** Maintenance task key used by `jobs/runMaintenanceOnce`. */
export const ALERT_CHECK_TASK = "observability.alerts"

const DAY_MS = 86_400_000
const MINUTE_MS = 60_000

export type AlertCheckResult = {
  /** Rules that crossed their threshold in this run. */
  fired: number
  /** Notify rows actually inserted; a duplicate day/rule inserts nothing. */
  queued: number
}

/** Active admins whose role assignment is unscoped, i.e. covers every channel. */
async function globalAdminEmails(p: Pick<Platform, "db">): Promise<string[]> {
  const rows = await p.db
    .selectDistinct({ email: adminUsers.email })
    .from(adminUsers)
    .innerJoin(adminRoleAssignments, eq(adminRoleAssignments.adminUserId, adminUsers.id))
    .where(and(eq(adminUsers.status, "active"), isNull(adminRoleAssignments.channelId)))
  return rows.map((row) => row.email.trim()).filter((email) => email.length > 0)
}

/** Only the metrics the database can answer today; every other rule is skipped. */
async function buildMetrics(p: Pick<Platform, "db">, now: number): Promise<AlertMetrics> {
  const [dead] = await p.db
    .select({ count: sql<number>`count(*)` })
    .from(outbox)
    .where(eq(outbox.status, "dead"))
  const [pending] = await p.db
    .select({ oldest: sql<number | null>`min(${outbox.createdAt})` })
    .from(outbox)
    .where(eq(outbox.status, "pending"))

  const metrics: AlertMetrics = { outboxDeadCount: Number(dead?.count ?? 0) }
  const oldest = pending?.oldest
  if (typeof oldest === "number") {
    metrics.outboxOldestPendingMinutes = Math.floor((now - oldest) / MINUTE_MS)
  }
  return metrics
}

/**
 * Evaluate the rules and queue an alert e-mail per rule and recipient. Returns what actually
 * happened so a duplicate day/rule run reports `queued: 0` instead of pretending to send again.
 */
export async function runAlertCheck(
  platform: Pick<Platform, "db" | "atomic">,
  /** `metrics` replaces the database snapshot, e.g. for a job that measured its own finding. */
  input: { now: number; metrics?: AlertMetrics },
): Promise<AlertCheckResult> {
  const metrics = input.metrics ?? (await buildMetrics(platform, input.now))
  const rules = DEFAULT_ALERT_RULES.filter((rule) => metrics[rule.metric] !== undefined)
  const fired = evaluateAlerts(metrics, rules)
  if (fired.length === 0) return { fired: 0, queued: 0 }

  const recipients = await globalAdminEmails(platform)
  if (recipients.length === 0) return { fired: fired.length, queued: 0 }

  const day = Math.floor(input.now / DAY_MS)
  const statements = (
    await Promise.all(
      fired.flatMap((alert) =>
        recipients.map((recipient) =>
          buildNotifyStatements(platform, {
            now: input.now,
            sourcePublicId: `alert:${day}:${alert.code}`,
            type: "alert_admin",
            salesChannelId: null,
            lang: "en",
            recipient,
            data: buildAlertAdminData(alert),
          }),
        ),
      ),
    )
  ).flat()
  if (statements.length === 0) return { fired: fired.length, queued: 0 }

  const changes = await platform.atomic(statements)
  return { fired: fired.length, queued: changes.reduce((sum, n) => sum + n, 0) }
}
