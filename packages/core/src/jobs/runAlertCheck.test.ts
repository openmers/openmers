import { outbox } from "@openmers/db"
import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { eq } from "drizzle-orm"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../features/__testing__/sqlitePlatform"
import { enqueueStatement } from "../features/outbox"
import { runAlertCheck } from "./runAlertCheck"

const NOW = 1_700_000_100_000
const MINUTE_MS = 60_000

function run(db: Database.Database, query: string, ...args: unknown[]): number {
  return Number(db.prepare(query).run(...args).lastInsertRowid)
}

function insertAdmin(db: Database.Database, id: string, email: string, status = "active"): number {
  return run(
    db,
    `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
     VALUES (?, 'Admin', ?, ?, ?, ?)`,
    id,
    email,
    status,
    NOW,
    NOW,
  )
}

function insertRole(db: Database.Database, id: string, code: string): number {
  return run(
    db,
    `INSERT INTO roles (public_id, code, name, is_system, created_at, updated_at)
     VALUES (?, ?, ?, 1, ?, ?)`,
    id,
    code,
    code,
    NOW,
    NOW,
  )
}

function assign(db: Database.Database, admin: number, role: number): void {
  run(
    db,
    `INSERT INTO admin_role_assignments (admin_user_id, role_id, channel_id, created_at)
     VALUES (?, ?, NULL, ?)`,
    admin,
    role,
    NOW,
  )
}

function seedAdmins(db: Database.Database): void {
  const role = insertRole(db, "role_global", "global_admin")
  assign(db, insertAdmin(db, "adm_active", "active@example.com"), role)
  assign(db, insertAdmin(db, "adm_off", "off@example.com", "suspended"), role)
}

function alertEmails(db: Database.Database): number {
  return db
    .prepare(
      `SELECT count(*) FROM outbox
       WHERE kind = 'notify' AND json_extract(payload, '$.type') = 'alert_admin'`,
    )
    .pluck()
    .get() as number
}

function alertRecipients(db: Database.Database): string[] {
  return db
    .prepare(
      `SELECT json_extract(payload, '$.recipient') FROM outbox
       WHERE kind = 'notify' AND json_extract(payload, '$.type') = 'alert_admin'`,
    )
    .pluck()
    .all() as string[]
}

describeOnTargets("runAlertCheck", (getDb) => {
  it("queues exactly one e-mail for a dead outbox row and none on the next run", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    seedAdmins(db)
    await p.atomic([
      enqueueStatement(p.db, { publicId: "evt_dead", kind: "notify", payload: {} }, NOW),
    ])
    await p.atomic([
      p.db.update(outbox).set({ status: "dead" }).where(eq(outbox.publicId, "evt_dead")).toSQL(),
    ])

    const first = await runAlertCheck(p, { now: NOW })
    expect(first).toEqual({ fired: 1, queued: 1 })
    expect(alertEmails(db)).toBe(1)
    expect(alertRecipients(db)).toEqual(["active@example.com"])

    const second = await runAlertCheck(p, { now: NOW + MINUTE_MS })
    expect(second).toEqual({ fired: 1, queued: 0 })
    expect(alertEmails(db)).toBe(1)
  })

  it("queues nothing on a healthy system", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    seedAdmins(db)

    const result = await runAlertCheck(p, { now: NOW })
    expect(result).toEqual({ fired: 0, queued: 0 })
    expect(alertEmails(db)).toBe(0)
  })

  it("alerts on an old pending outbox row", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    seedAdmins(db)
    await p.atomic([
      enqueueStatement(
        p.db,
        { publicId: "evt_pending", kind: "notify", payload: {} },
        NOW - 20 * MINUTE_MS,
      ),
    ])

    const result = await runAlertCheck(p, { now: NOW })
    expect(result).toEqual({ fired: 1, queued: 1 })
    expect(alertEmails(db)).toBe(1)
  })
})
