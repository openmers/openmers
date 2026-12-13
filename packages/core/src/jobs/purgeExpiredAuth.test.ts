import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../features/__testing__/sqlitePlatform"
import { purgeExpiredAuth } from "./purgeExpiredAuth"

const NOW = 1_700_000_100_000
const HOUR_MS = 3_600_000

describeOnTargets("purgeExpiredAuth", (getDb) => {
  it("deletes expired rows, keeps live ones and invites still inside the reset budget window", async () => {
    const db = getDb()
    const admin = db
      .prepare(
        `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
         VALUES ('adm_1', 'Admin', 'a@example.com', 'active', ?, ?)`,
      )
      .run(NOW, NOW).lastInsertRowid
    const session = db.prepare(
      `INSERT INTO admin_sessions (admin_user_id, token, expires_at, session_version, permissions, created_at, updated_at)
       VALUES (?, ?, ?, 0, '{}', ?, ?)`,
    )
    session.run(admin, "expired", NOW - 1, NOW, NOW)
    session.run(admin, "live", NOW + 1, NOW, NOW)
    const verification = db.prepare(
      `INSERT INTO auth_verifications (identifier, value, expires_at, created_at, updated_at)
       VALUES (?, 'v', ?, ?, ?)`,
    )
    verification.run("expired", NOW, NOW, NOW)
    verification.run("live", NOW + 1, NOW, NOW)
    const invite = db.prepare(
      `INSERT INTO admin_invites (admin_user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)`,
    )
    invite.run(admin, "old", NOW - 1, NOW - 2 * HOUR_MS)
    invite.run(admin, "in-window", NOW - 1, NOW - HOUR_MS / 2)
    invite.run(admin, "live", NOW + HOUR_MS, NOW)

    expect(await purgeExpiredAuth(sqlitePlatform(db), NOW)).toBe(3)
    const left = (table: string, column: string) =>
      (db.prepare(`SELECT ${column} AS v FROM ${table} ORDER BY id`).all() as { v: string }[]).map(
        (row) => row.v,
      )
    expect(left("admin_sessions", "token")).toEqual(["live"])
    expect(left("auth_verifications", "identifier")).toEqual(["live"])
    expect(left("admin_invites", "token_hash")).toEqual(["in-window", "live"])
  })
})
