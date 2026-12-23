import { auditLog, outbox } from "@openmers/db"
import { describeOnTargets } from "@openmers/test-utils"
import { eq } from "drizzle-orm"
import { expect, it } from "vitest"
import {
  createDeliverWebhook,
  installPrivateApp,
  runOutboxOnce,
  uninstallApp,
  verifySignature,
} from "../../../packages/core/src"
import {
  ADMIN_ID,
  enqueue,
  fakeFetch,
  HOOK,
  handler,
  install,
  job,
  NOW,
  PUBLIC_RESOLVE,
  webhookPlatform,
} from "./webhookHelpers"

// 04-genisletme/03 §3: uninstall sends `app.uninstalled` to the removed app.
describeOnTargets("app.uninstalled delivery", (getDb) => {
  const platform = () => webhookPlatform(getDb())

  it("delivers app.uninstalled to the removed app only, once, with an audit row", async () => {
    const p = await platform()
    const { app, webhookSecret } = await installPrivateApp(
      p,
      {
        name: "Loyalty",
        permissions: [],
        installedByAdminId: ADMIN_ID,
        webhooks: [
          { topic: "order.placed", url: HOOK },
          { topic: "app.uninstalled", url: HOOK },
        ],
      },
      NOW,
    )
    const other = await installPrivateApp(
      p,
      {
        name: "Other",
        permissions: [],
        installedByAdminId: ADMIN_ID,
        webhooks: [{ topic: "app.uninstalled", url: "https://other.example/hooks" }],
      },
      NOW,
    )
    const input = { publicId: app.publicId, adminUserId: ADMIN_ID }
    expect(await uninstallApp(p, input, NOW)).toBe(true)
    expect(await uninstallApp(p, input, NOW + 1)).toBe(false)

    const rows = await p.db.select().from(outbox)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ event: "app.uninstalled", appInstallationId: app.id })
    const audits = await p.db.select().from(auditLog).where(eq(auditLog.action, "apps:uninstall"))
    expect(audits).toHaveLength(1)
    // Subscriptions no longer apply: a later event reaches only the other app.
    expect(await enqueue(p, "order.placed")).toBe(0)

    const { calls, fetchImpl } = fakeFetch(200)
    expect(await runOutboxOnce(p, handler(fetchImpl), { now: NOW })).toMatchObject({ sent: 1 })
    const call = calls[0]
    if (!call || !webhookSecret) throw new Error("no delivery")
    const headers = call.init.headers as Record<string, string>
    expect(call.url).toBe(HOOK)
    expect(headers["X-Openmers-Event"]).toBe("app.uninstalled")
    expect(JSON.parse(String(call.init.body))).toEqual({ app: app.publicId, uninstalledAt: NOW })
    expect(
      await verifySignature(
        headers["X-Openmers-Signature"] ?? "",
        String(call.init.body),
        webhookSecret,
        NOW,
      ),
    ).toBe(true)
    expect(other.app.status).toBe("active")
  })

  it("settles any other topic for an uninstalled app without posting", async () => {
    const p = await platform()
    const { app } = await install(p, true)
    await uninstallApp(p, { publicId: app.publicId, adminUserId: ADMIN_ID }, NOW)
    const { calls, fetchImpl } = fakeFetch(200)
    const deliver = createDeliverWebhook({
      fetch: fetchImpl,
      resolve: PUBLIC_RESOLVE,
    })
    await expect(deliver(job(app.id), { platform: p, now: NOW })).resolves.toBeUndefined()
    expect(calls).toHaveLength(0)
  })
})
