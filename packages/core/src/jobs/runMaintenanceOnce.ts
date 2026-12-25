import { releaseStuckAgents } from "../features/agents"
import {
  type AuditArchive,
  archiveExpiredAudit,
  DEFAULT_AUDIT_RETENTION_DAYS,
  retainExpiredAudit,
  sealAuditLog,
  writeAnchor,
} from "../features/audit"
import { notifyBackInStock } from "../features/backInStock"
import { purgeExpiredCarts, remindAbandonedCarts } from "../features/cart"
import { refreshSalesRanks } from "../features/catalogIndex"
import { reconcileJob, releaseReservationStatements, sweepExpired } from "../features/checkout"
import { retentionSweep } from "../features/customers/deletion/retentionSweep"
import { runEmailAutomations } from "../features/emailAutomations"
import { withTimeout } from "../features/extend"
import { autoCompleteDelivered } from "../features/fulfillment/jobs/autoCompleteDelivered"
import { purgeExpired } from "../features/idempotency"
import { runDueLaunches } from "../features/launches"
import { sweepCartUploads, sweepPending } from "../features/media"
import { runDeadManSwitch } from "../features/observability"
import { remindDuePayments } from "../features/orders/due/remindDuePayments"
import { purgeSent, requeueStuck } from "../features/outbox"
import { OUTBOX_LIMITS, type OutboxLimits } from "../features/outbox/types"
import { syncAutomatedPolicies } from "../features/pages"
import type { PaymentRegistry } from "../features/payments"
import { maintainPriceLists, updateRates } from "../features/pricing"
import { purgeVisits, verifyRecentDays } from "../features/reports"
import { claimRun, finishRun, lastDoneRunAt } from "../features/scheduled"
import { getSettings, resolveSetting } from "../features/settings"
import type { Platform } from "../platform"
import {
  CHECKOUT_TASKS,
  describeError,
  MAINTENANCE_TASKS,
  type MaintenanceTaskResult,
  RATES_TASK,
} from "./maintenanceTasks"
import { purgeExpiredAuth } from "./purgeExpiredAuth"
import { runAlertCheck } from "./runAlertCheck"
import { runScheduledPublishing } from "./runScheduledPublishing"
import { runStockAudit } from "./runStockAudit"

/** 04-olaylar-isler-outbox "5 min sweep": the period key is also 5 minutes. */
export const MAINTENANCE_PERIOD_MS = 300_000

/** A job that hangs (a provider that never answers) must not hold up the jobs after it. The work itself goes on. */
const TASK_TIMEOUT_MS = 120_000

/** Daily report verification claims one run per UTC day, independent of the 5-min sweep period. */
const DAY_MS = 86_400_000

export type MaintenanceResult = {
  period: number
  tasks: Record<keyof typeof MAINTENANCE_TASKS, MaintenanceTaskResult> &
    Partial<Record<keyof typeof CHECKOUT_TASKS | "updateRates", MaintenanceTaskResult>>
}

export type RunMaintenanceOnceInput = {
  now: number
  periodMs?: number
  limits?: OutboxLimits
  taskTimeoutMs?: number
  /** Installed payment methods; enables the manual-method sweep and reconciliation. */
  payments?: Pick<PaymentRegistry, "all">
  /** Loads the central bank's bulletin; enables the daily exchange rates. */
  loadRates?: () => Promise<string>
}

/**
 * Sweep jobs: requeue stuck `sending` rows, delete old `sent` rows, expired idempotency keys,
 * stale uploads, abandoned cart images and unbought expired carts; seal the audit chain, write the
 * daily anchor, archive sealed rows past `audit.retention_days` and prune only what the archives
 * proved; with a payment registry also the manual-method checkout sweep and reconciliation. Each
 * job runs **once per period** via `claimRun`, so concurrent triggers run it once; one job's
 * failure does not stop the others.
 */
export async function runMaintenanceOnce(
  platform: Platform,
  input: RunMaintenanceOnceInput,
): Promise<MaintenanceResult> {
  const periodMs = input.periodMs ?? MAINTENANCE_PERIOD_MS
  const period = Math.floor(input.now / periodMs) * periodMs
  const limits = input.limits ?? OUTBOX_LIMITS
  const timeoutMs = input.taskTimeoutMs ?? TASK_TIMEOUT_MS

  const run = async (
    task: string,
    work: () => Promise<number>,
    taskPeriod = period,
  ): Promise<MaintenanceTaskResult> => {
    // A failing claim or finish write must not reject the whole tick and skip the later jobs.
    let claimed: number | null
    try {
      claimed = await claimRun(platform, { task, period: taskPeriod, now: input.now })
    } catch (error) {
      return { ran: false, affected: 0, error: describeError(error) }
    }
    if (claimed === null) return { ran: false, affected: 0 }
    let result: MaintenanceTaskResult
    try {
      result = { ran: true, affected: await withTimeout(work, { ms: timeoutMs }) }
    } catch (error) {
      result = { ran: true, affected: 0, error: describeError(error) }
    }
    try {
      await finishRun(platform, {
        task,
        period: taskPeriod,
        startedAt: claimed,
        now: input.now,
        status: result.error === undefined ? "done" : "failed",
        error: result.error,
      })
    } catch {
      // The run row stays `running`; the job's own outcome is still reported.
    }
    return result
  }

  const daily = (task: string, work: () => Promise<number>) =>
    run(task, work, Math.floor(input.now / DAY_MS) * DAY_MS)

  const requeue = await run(MAINTENANCE_TASKS.requeueStuck, () =>
    requeueStuck(platform, { now: input.now, limits }),
  )
  const sent = await run(MAINTENANCE_TASKS.purgeSent, () =>
    purgeSent(platform, { now: input.now, limits }),
  )
  // Chain first, anchor second: the daily anchor must point at a sealed tail. The KEK comes from the
  // platform (audit does not read the vault); without it the anchor is skipped in demo mode.
  const seal = await run(MAINTENANCE_TASKS.sealAudit, async () => {
    const { sealed } = await sealAuditLog(platform)
    await writeAnchor({ db: platform.db, secrets: { kek: platform.secrets.kek } }, input.now)
    return sealed
  })

  // Archive then retention: the delete step receives only the archives this run produced (and
  // re-read); a failed archive leaves `archives` empty, so retention deletes nothing.
  let archives: AuditArchive[] = []
  const archive = await run(MAINTENANCE_TASKS.archiveAudit, async () => {
    const settings = await getSettings(platform.db, [{ scope: "global", scopeId: 0 }])
    const days = resolveSetting("audit.retention_days", settings, null)
    const retentionDays = typeof days === "number" ? days : DEFAULT_AUDIT_RETENTION_DAYS
    archives = await archiveExpiredAudit(platform, { now: input.now, retentionDays })
    return archives.length
  })
  const retain = await run(MAINTENANCE_TASKS.retainAudit, async () => {
    if (archive.error !== undefined) throw new Error(`archive failed: ${archive.error}`)
    const result = await retainExpiredAudit(platform, { archives })
    return result.deleted
  })

  const media = { platform, now: input.now }
  // Reports verify once per UTC day; the result counts (channel, day) summaries rebuilt on mismatch.
  const reports = await daily(MAINTENANCE_TASKS.verifyReports, () =>
    verifyRecentDays(platform, { now: input.now }),
  )
  // Deletion requests past their 10-day wait are anonymized once per UTC day.
  const retention = await daily(MAINTENANCE_TASKS.retentionSweep, () =>
    retentionSweep(platform, {
      now: input.now,
      releaseReservation: releaseReservationStatements,
    }),
  )
  const tasks: MaintenanceResult["tasks"] = {
    requeueStuck: requeue,
    releaseStuckAgents: await run(MAINTENANCE_TASKS.releaseStuckAgents, () =>
      releaseStuckAgents(platform, input.now),
    ),
    purgeSent: sent,
    purgeIdempotency: await run(MAINTENANCE_TASKS.purgeIdempotency, () =>
      purgeExpired(platform, input.now),
    ),
    purgeExpiredAuth: await run(MAINTENANCE_TASKS.purgeExpiredAuth, () =>
      purgeExpiredAuth(platform, input.now),
    ),
    sealAudit: seal,
    archiveAudit: archive,
    retainAudit: retain,
    verifyReports: reports,
    retentionSweep: retention,
    // Delivered orders move to `completed` after the channel's return window, through the normal
    // transition (event row and audit).
    autoCompleteDelivered: await run(MAINTENANCE_TASKS.autoCompleteDelivered, () =>
      autoCompleteDelivered(platform, { now: input.now }),
    ),
    purgeVisits: await daily(MAINTENANCE_TASKS.purgeVisits, () => purgeVisits(platform, input.now)),
    refreshCatalogSales: await daily(MAINTENANCE_TASKS.refreshCatalogSales, () =>
      refreshSalesRanks(platform).then(() => 0),
    ),
    auditStock: await daily(MAINTENANCE_TASKS.auditStock, () => runStockAudit(platform, input)),
    sweepPendingMedia: await run(MAINTENANCE_TASKS.sweepPendingMedia, () => sweepPending(media)),
    sweepCartUploads: await run(MAINTENANCE_TASKS.sweepCartUploads, () => sweepCartUploads(media)),
    purgeExpiredCarts: await run(MAINTENANCE_TASKS.purgeExpiredCarts, () =>
      purgeExpiredCarts(platform, { now: input.now }),
    ),
    remindAbandonedCarts: await run(MAINTENANCE_TASKS.remindAbandonedCarts, () =>
      remindAbandonedCarts(platform, { now: input.now }),
    ),
    emailAutomations: await run(MAINTENANCE_TASKS.emailAutomations, () =>
      runEmailAutomations(platform, input.now),
    ),
    remindDuePayments: await run(MAINTENANCE_TASKS.remindDuePayments, () =>
      remindDuePayments(platform, input.now),
    ),
    notifyBackInStock: await run(MAINTENANCE_TASKS.notifyBackInStock, () =>
      notifyBackInStock(platform, { now: input.now }),
    ),
    expirePriceLists: await run(MAINTENANCE_TASKS.expirePriceLists, async () => {
      const since = await lastDoneRunAt(platform, MAINTENANCE_TASKS.expirePriceLists)
      return maintainPriceLists({ platform, now: input.now }, since)
    }),
    launches: await run(MAINTENANCE_TASKS.launches, () => runDueLaunches(platform, input.now)),
    publishScheduled: await run(MAINTENANCE_TASKS.publishScheduled, async () => {
      const since = await lastDoneRunAt(platform, MAINTENANCE_TASKS.publishScheduled)
      return runScheduledPublishing(platform, input.now, since)
    }),
    syncPolicies: await daily(MAINTENANCE_TASKS.syncPolicies, () =>
      syncAutomatedPolicies(platform, input.now),
    ),
    deadManSwitch: await run(MAINTENANCE_TASKS.deadManSwitch, async () => {
      const result = await runDeadManSwitch(platform, { now: input.now })
      return result.pinged ? 1 : 0
    }),
    alerts: await run(MAINTENANCE_TASKS.alerts, async () => {
      const result = await runAlertCheck(platform, { now: input.now })
      return result.queued
    }),
  }
  const { payments, loadRates } = input
  if (loadRates) {
    tasks.updateRates = await run(RATES_TASK, () => updateRates(platform, input.now, loadRates))
  }
  if (payments) {
    const ctx = { platform, now: input.now }
    const manual = payments
      .all()
      .filter((m) => m.handler.kind === "manual" && !m.handler.settleOnConfirm)
      .map((m) => m.id)
    tasks.sweepExpired = await run(CHECKOUT_TASKS.sweepExpired, () =>
      sweepExpired(ctx, { methodIds: manual }),
    )
    tasks.reconcile = await run(CHECKOUT_TASKS.reconcile, async () => {
      const r = await reconcileJob(ctx, { payments })
      return r.changed + r.refunds
    })
  }
  return { period, tasks }
}
