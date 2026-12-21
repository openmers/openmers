import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { REPORT_EXPORT_EVENT } from "./events"
import { requesterHasPolicy } from "./requesterPolicy"
import { runReportExport } from "./runExport"

const NOW = Date.UTC(2026, 0, 1, 12)

type Db = import("better-sqlite3").Database
const run = (db: Db, text: string, ...args: unknown[]) =>
  Number(db.prepare(text).run(...args).lastInsertRowid)

function seed(db: Db) {
  const channelId = run(
    db,
    `INSERT INTO channels (public_id, code, default_currency, currencies, default_lang, langs,
       timezone, created_at, updated_at)
     VALUES ('chn_main', 'main', 'USD', '["USD"]', 'en', '["en"]', 'UTC', ?, ?)`,
    NOW,
    NOW,
  )
  const admin = (email: string) =>
    run(
      db,
      `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
       VALUES (?, 'Admin', ?, 'active', ?, ?)`,
      `adm_${email}`,
      email,
      NOW,
      NOW,
    )
  return { channelId, own: admin("own@example.com"), viaRole: admin("role@example.com") }
}

function policy(db: Db, resource: string, target: { adminId?: number; roleId?: number }) {
  run(
    db,
    `INSERT INTO access_policies
       (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
     VALUES (?, 'test', ?, ?, ?, '{"assigned_to":1}', 1, ?, ?)`,
    `pol_${resource}_${target.adminId ?? target.roleId}`,
    target.roleId ?? null,
    target.adminId ?? null,
    resource,
    NOW,
    NOW,
  )
}

describeOnTargets("report export requester policy", (getDb) => {
  it("finds the requester's own and role policies for the kinds that carry their rows", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    const { own, viaRole } = seed(db)
    policy(db, "orders", { adminId: own })
    const role = run(
      db,
      `INSERT INTO roles (public_id, code, name, is_system, created_at, updated_at)
       VALUES ('rol_scoped', 'scoped', 'Scoped', 0, ?, ?)`,
      NOW,
      NOW,
    )
    run(
      db,
      "INSERT INTO admin_role_assignments (admin_user_id, role_id, created_at) VALUES (?, ?, ?)",
      viaRole,
      role,
      NOW,
    )
    policy(db, "customers", { roleId: role })

    expect(await requesterHasPolicy(platform, own, "orders")).toBe(true)
    expect(await requesterHasPolicy(platform, own, "order_lines")).toBe(true)
    expect(await requesterHasPolicy(platform, own, "customers")).toBe(false)
    expect(await requesterHasPolicy(platform, own, "stock")).toBe(false)
    expect(await requesterHasPolicy(platform, viaRole, "customers")).toBe(true)
    expect(await requesterHasPolicy(platform, viaRole, "order_lines")).toBe(false)
    policy(db, "products", { roleId: role })
    for (const kind of ["products", "stock", "low_stock"] as const) {
      expect(await requesterHasPolicy(platform, viaRole, kind), kind).toBe(true)
      expect(await requesterHasPolicy(platform, own, kind), kind).toBe(false)
    }
  })

  it("writes nothing when the requester gained an orders policy after queueing", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    const { channelId, own } = seed(db)
    policy(db, "orders", { adminId: own })

    await runReportExport(
      {
        id: 1,
        publicId: "evt_scoped",
        kind: "event",
        topic: REPORT_EXPORT_EVENT,
        payload: {
          kind: "orders",
          channelId,
          from: "2026-01-01",
          to: "2026-01-01",
          adminUserId: own,
        },
        appInstallationId: null,
        attempts: 0,
      },
      { platform, now: NOW },
    )
    expect(platform.storage.keys()).toHaveLength(0)
    expect(db.prepare("SELECT count(*) AS n FROM outbox WHERE kind = 'notify'").get()).toEqual({
      n: 0,
    })
  })

  it("writes nothing when the requester lost export permission before the job runs", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    const { channelId, own } = seed(db)
    const role = run(
      db,
      `INSERT INTO roles (public_id, code, name, is_system, created_at, updated_at)
       VALUES ('rol_exporter', 'exporter', 'Exporter', 0, ?, ?)`,
      NOW,
      NOW,
    )
    run(
      db,
      "INSERT INTO admin_role_assignments (admin_user_id, role_id, channel_id, created_at) VALUES (?, ?, ?, ?)",
      own,
      role,
      channelId,
      NOW,
    )
    for (const permission of ["reports:read", "customers:read", "customers:read_pii"]) {
      run(
        db,
        "INSERT INTO role_permissions (role_id, permission, created_at) VALUES (?, ?, ?)",
        role,
        permission,
        NOW,
      )
    }
    const job = (publicId: string) => ({
      id: 1,
      publicId,
      kind: "event" as const,
      topic: REPORT_EXPORT_EVENT,
      payload: {
        kind: "customers",
        channelId,
        adminUserId: own,
      },
      appInstallationId: null,
      attempts: 0,
    })

    await runReportExport(job("evt_export_ok"), { platform, now: NOW })
    expect(platform.storage.keys()).toHaveLength(1)
    expect(db.prepare("SELECT count(*) AS n FROM outbox WHERE kind = 'notify'").get()).toEqual({
      n: 1,
    })

    run(
      db,
      "DELETE FROM role_permissions WHERE role_id = ? AND permission = 'customers:read'",
      role,
    )
    await runReportExport(job("evt_export_revoked"), { platform, now: NOW })
    expect(platform.storage.keys()).toHaveLength(1)
    expect(db.prepare("SELECT count(*) AS n FROM outbox WHERE kind = 'notify'").get()).toEqual({
      n: 1,
    })
  })
})
