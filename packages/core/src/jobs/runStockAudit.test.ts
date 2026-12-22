import { stockLevels } from "@openmers/db"
import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { afterEach, expect, it, vi } from "vitest"
import { sqlitePlatform } from "../features/__testing__/sqlitePlatform"
import { MAINTENANCE_TASKS } from "./maintenanceTasks"
import { runMaintenanceOnce } from "./runMaintenanceOnce"
import { runStockAudit, STOCK_AUDIT_TASK } from "./runStockAudit"

const NOW = 1_700_000_100_000

function seed(db: Database.Database, reserved: number): void {
  const run = (text: string, ...args: unknown[]) =>
    Number(db.prepare(text).run(...args).lastInsertRowid)
  const tax = run(
    "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('std', 'std', ?, ?)",
    NOW,
    NOW,
  )
  const product = run(
    "INSERT INTO products (public_id, created_at, updated_at) VALUES ('prod_1', ?, ?)",
    NOW,
    NOW,
  )
  const variant = run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at, updated_at)
     VALUES ('var_1', ?, 'SKU-1', ?, ?, ?)`,
    product,
    tax,
    NOW,
    NOW,
  )
  const location = run(
    `INSERT INTO stock_locations (public_id, name, created_at, updated_at)
     VALUES ('loc_1', 'Depot', ?, ?)`,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO stock_levels (variant_id, location_id, on_hand, reserved, created_at, updated_at)
     VALUES (?, ?, 0, ?, ?, ?)`,
    variant,
    location,
    reserved,
    NOW,
    NOW,
  )
  const role = run(
    `INSERT INTO roles (public_id, code, name, is_system, created_at, updated_at)
     VALUES ('role_global', 'global_admin', 'global_admin', 1, ?, ?)`,
    NOW,
    NOW,
  )
  const admin = run(
    `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
     VALUES ('adm_1', 'Admin', 'ops@example.com', 'active', ?, ?)`,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO admin_role_assignments (admin_user_id, role_id, channel_id, created_at)
     VALUES (?, ?, NULL, ?)`,
    admin,
    role,
    NOW,
  )
}

function driftAlerts(db: Database.Database): number {
  return db
    .prepare(
      `SELECT count(*) FROM outbox WHERE kind = 'notify'
       AND json_extract(payload, '$.type') = 'alert_admin'
       AND json_extract(payload, '$.data.code') = 'stock_counter_drift'`,
    )
    .pluck()
    .get() as number
}

describeOnTargets("runStockAudit", (getDb) => {
  const platform = () => sqlitePlatform(getDb())
  afterEach(() => vi.restoreAllMocks())

  it("is registered as a daily maintenance task", async () => {
    expect(MAINTENANCE_TASKS.auditStock).toBe(STOCK_AUDIT_TASK)
    const p = platform()
    const first = await runMaintenanceOnce(p, { now: NOW })
    expect(first.tasks.auditStock).toEqual({ ran: true, affected: 0 })
    // A later 5-minute period on the same UTC day does not run it again.
    const later = await runMaintenanceOnce(p, { now: NOW + 600_000 })
    expect(later.tasks.auditStock.ran).toBe(false)
  })

  it("logs and alerts a drift without touching the counters", async () => {
    seed(getDb(), 2)
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const p = platform()

    await expect(runStockAudit(p, { now: NOW })).resolves.toBe(1)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("1 stock counter drift(s)"))
    expect(driftAlerts(getDb())).toBe(1)
    const [level] = await p.db.select().from(stockLevels)
    expect(level?.reserved).toBe(2)
  })

  it("stays silent when every counter matches", async () => {
    seed(getDb(), 0)
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})

    await expect(runStockAudit(platform(), { now: NOW })).resolves.toBe(0)
    expect(warn).not.toHaveBeenCalled()
    expect(driftAlerts(getDb())).toBe(0)
  })
})
