import { openTestDb } from "@openmers/test-utils"
import { expect, it } from "vitest"
import type { Platform } from "../../../platform"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { resumeWebhooks } from "./resumeWebhooks"

const NOW = 1_700_000_000_000

it("a losing concurrent resume returns false and writes no audit row", async () => {
  const conn = openTestDb()
  const p = sqlitePlatform(conn)
  const adminUserId = Number(
    conn
      .prepare(
        `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
         VALUES ('adm_res1', 'Ada', 'ada-res@example.com', 'active', ?, ?)`,
      )
      .run(NOW, NOW).lastInsertRowid,
  )
  conn
    .prepare(
      `INSERT INTO app_installations (public_id, app_key, kind, name, manifest, permissions,
         token_prefix, token_hash, status, webhooks_suspended_at, consecutive_failures,
         installed_by_admin_id, created_at, updated_at)
       VALUES ('app_res1', 'test.resume', 'private', 'Resume', '{}', '[]', 'tok', 'hash', 'active',
         ?, 5, ?, ?, ?)`,
    )
    .run(NOW, adminUserId, NOW, NOW)
  const input = { publicId: "app_res1", adminUserId }
  // The rival resume (same request clock) lands between this call's read and its batch.
  const racing: Pick<Platform, "db" | "atomic"> = {
    db: p.db,
    atomic: async (statements) => {
      await resumeWebhooks(p, input, NOW + 1)
      return p.atomic(statements)
    },
  }
  expect(await resumeWebhooks(racing, input, NOW + 1)).toBe(false)
  expect(
    conn
      .prepare("SELECT count(*) FROM audit_log WHERE action = 'apps:webhooks_resumed'")
      .pluck()
      .get(),
  ).toBe(1)
})
