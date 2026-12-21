import { createAdminUser, openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { runOutboxOnce } from "../../../jobs/runOutboxOnce"
import type { Platform } from "../../../platform"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { enqueueStatement } from "../../outbox"
import { installPrivateApp } from "../install/installPrivateApp"
import { uninstallApp } from "../uninstallApp"
import { createDeliverWebhook } from "./deliverWebhook"
import { resumeWebhooks } from "./resumeWebhooks"

const NOW = 1_700_000_000_000
const HOUR = 3_600_000
const ADMIN_ID = 1

type Db = Database.Database

async function setup(conn: Db) {
  const p: Platform = { ...sqlitePlatform(conn), secrets: { kek: "test-kek" } }
  await createAdminUser(conn, {
    id: ADMIN_ID,
    publicId: "adm_wh_inact1",
    name: "Admin",
    email: "admin@example.com",
    now: NOW,
  })
  const { app } = await installPrivateApp(
    p,
    {
      name: "Loyalty",
      permissions: [],
      installedByAdminId: ADMIN_ID,
      webhooks: [{ topic: "order.placed", url: "https://app.example/hooks" }],
    },
    NOW,
  )
  await p.atomic([
    enqueueStatement(
      p.db,
      {
        kind: "webhook",
        event: "order.placed",
        payload: { order: "ord_1" },
        appInstallationId: app.id,
      },
      NOW,
    ),
  ])
  let posts = 0
  const handlers = {
    webhook: createDeliverWebhook({
      fetch: async () => {
        posts += 1
        return new Response(null, { status: 204 })
      },
    }),
  }
  // Runs one tick per hour so every deferral or backoff window has passed.
  const tick = async (times: number, from: number) => {
    for (let i = 0; i < times; i++) await runOutboxOnce(p, handlers, { now: from + i * HOUR })
  }
  const row = () =>
    conn
      .prepare(
        "SELECT status, attempts, next_attempt_at AS nextAttemptAt FROM outbox WHERE event = 'order.placed'",
      )
      .get() as { status: string; attempts: number; nextAttemptAt: number }
  return { p, app, tick, row, posts: () => posts }
}

describe("webhook rows of an inactive app", () => {
  let conn: Db
  beforeEach(() => {
    conn = openTestDb()
  })
  afterEach(() => {
    conn.close()
  })

  it("uninstall settles the app's queued rows instead of leaving them to die", async () => {
    const { p, app, tick, row, posts } = await setup(conn)
    expect(await uninstallApp(p, { publicId: app.publicId, adminUserId: ADMIN_ID }, NOW)).toBe(true)
    expect(row().status).toBe("sent")
    await tick(12, NOW)
    expect(row()).toMatchObject({ status: "sent", attempts: 0 })
    expect(posts()).toBe(0)
  })

  it("a row whose app is already uninstalled settles on delivery without retries", async () => {
    const { tick, row, posts } = await setup(conn)
    conn.prepare("UPDATE app_installations SET status = 'uninstalled'").run()
    await tick(12, NOW)
    expect(row()).toMatchObject({ status: "sent", attempts: 0 })
    expect(posts()).toBe(0)
  })

  it("a suspended app's row is deferred, never dead, and delivered after resume", async () => {
    const { p, app, tick, row, posts } = await setup(conn)
    conn.prepare("UPDATE app_installations SET webhooks_suspended_at = ?").run(NOW)
    await tick(12, NOW)
    expect(row()).toMatchObject({ status: "pending", attempts: 0 })
    expect(posts()).toBe(0)

    const later = NOW + 12 * HOUR + 1
    expect(await resumeWebhooks(p, { publicId: app.publicId, adminUserId: ADMIN_ID }, later)).toBe(
      true,
    )
    expect(row().nextAttemptAt).toBe(later)
    await tick(1, later)
    expect(row().status).toBe("sent")
    expect(posts()).toBe(1)
  })
})
