import { DEAD_MAN_SWITCH_TASK } from "../features/observability"
import { ALERT_CHECK_TASK } from "./runAlertCheck"
import { STOCK_AUDIT_TASK } from "./runStockAudit"

/** Names the maintenance jobs are claimed under in `scheduled_runs`. */
export const MAINTENANCE_TASKS = {
  requeueStuck: "outbox.requeue_stuck",
  releaseStuckAgents: "agents.release_stuck",
  purgeSent: "outbox.purge_sent",
  purgeIdempotency: "idempotency.purge_expired",
  purgeExpiredAuth: "auth.purge_expired",
  sweepPendingMedia: "media.sweep_pending",
  sweepCartUploads: "media.sweep_cart_uploads",
  purgeExpiredCarts: "carts.purge_expired",
  remindAbandonedCarts: "carts.remind_abandoned",
  emailAutomations: "email.automations",
  remindDuePayments: "orders.remind_due_payments",
  notifyBackInStock: "back_in_stock.notify",
  syncPolicies: "pages.sync_policies",
  launches: "launches.run",
  publishScheduled: "catalog.publish_scheduled",
  expirePriceLists: "pricing.expire_lists",
  sealAudit: "audit.seal",
  archiveAudit: "audit.archive",
  retainAudit: "audit.retain",
  verifyReports: "reports.verify",
  purgeVisits: "reports.purge_visits",
  retentionSweep: "customers.retention_sweep",
  autoCompleteDelivered: "orders.auto_complete_delivered",
  refreshCatalogSales: "catalog.refresh_sales",
  auditStock: STOCK_AUDIT_TASK,
  deadManSwitch: DEAD_MAN_SWITCH_TASK,
  alerts: ALERT_CHECK_TASK,
} as const

/** Checkout jobs (05-sepet §4, §6); they run only when a payment registry is given. */
export const CHECKOUT_TASKS = {
  sweepExpired: "checkout.sweep_expired",
  reconcile: "checkout.reconcile",
} as const

/** Runs only when the caller can load the central bank's bulletin. */
export const RATES_TASK = "pricing.update_rates"

export type MaintenanceTaskResult = {
  /** `false` = the period was already claimed by another trigger; the job did not run. */
  ran: boolean
  affected: number
  error?: string
}

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
