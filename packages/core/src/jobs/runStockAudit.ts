// Daily stock counter audit: walks every stock level through the read-only `auditReserved` pages,
// logs how many counters drifted and raises the `stock_counter_drift` alert. It never corrects
// data; an operator decides what to repair.
import { type AuditReservedCursor, auditReserved } from "../features/stock"
import type { Platform } from "../platform"
import { runAlertCheck } from "./runAlertCheck"

/** Maintenance task key used by `jobs/runMaintenanceOnce`. */
export const STOCK_AUDIT_TASK = "stock.audit_reserved"

// shortcut: one tick checks at most 50 pages (5,000 levels) to stay inside the per-invocation
// query budget; store the cursor in settings and resume next day once catalogs grow past that.
const MAX_PAGES = 50

/** Returns the number of drift findings; zero findings log nothing and send nothing. */
export async function runStockAudit(
  platform: Pick<Platform, "db" | "atomic">,
  input: { now: number },
): Promise<number> {
  let cursor: AuditReservedCursor | undefined
  let drifts = 0
  let checked = 0
  let pages = 0
  do {
    const page = await auditReserved(platform, { cursor })
    drifts += page.drifts.length
    checked += page.checked
    cursor = page.nextCursor ?? undefined
  } while (cursor && ++pages < MAX_PAGES)

  if (drifts > 0) {
    console.warn(
      `[${STOCK_AUDIT_TASK}] ${drifts} stock counter drift(s) in ${checked} level(s)` +
        (cursor ? " (partial pass)" : ""),
    )
    await runAlertCheck(platform, { now: input.now, metrics: { stockCounterDrifts: drifts } })
  }
  return drifts
}
