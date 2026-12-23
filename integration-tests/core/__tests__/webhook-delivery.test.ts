import { appInstallations, auditLog, outbox } from "@openmers/db"
import { describeOnTargets } from "@openmers/test-utils"
import { eq } from "drizzle-orm"
import { expect, it } from "vitest"
import {
  createDeliverWebhook,
  installPrivateApp,
  requeueDead,
  rotateWebhookSecret,
  runOutboxOnce,
  verifySignature,
  WEBHOOK_SECRET_OVERLAP_MS,
} from "../../../packages/core/src"
import {
  ADMIN_ID,
  appRow,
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

describeOnTargets("webhook delivery", (getDb) => {
  const platform = () => webhookPlatform(getDb())

  it("writes no outbox row when nothing is subscribed", async () => {
    const p = await platform()
    await install(p, false)
    expect(await enqueue(p)).toBe(0)
    expect(await p.db.select().from(outbox)).toHaveLength(0)
  })

  it("delivers one signed row per subscriber", async () => {
    const p = await platform()
    const { app, webhookSecret } = await install(p, true)
    expect(await enqueue(p)).toBe(1)

    const { calls, fetchImpl } = fakeFetch(200)
    const counters = await runOutboxOnce(p, handler(fetchImpl), { now: NOW })
    expect(counters).toMatchObject({ claimed: 1, sent: 1 })

    const call = calls[0]
    if (!call || !webhookSecret) throw new Error("no delivery")
    const headers = call.init.headers as Record<string, string>
    const body = String(call.init.body)
    expect(call.url).toBe(HOOK)
    expect(headers["X-Openmers-Event"]).toBe("order.placed")
    expect(headers["X-Openmers-Event-Id"]).toMatch(/^evt_/)
    expect(
      await verifySignature(headers["X-Openmers-Signature"] ?? "", body, webhookSecret, NOW),
    ).toBe(true)

    const [row] = await p.db.select().from(outbox)
    expect(row?.status).toBe("sent")
    expect((await appRow(p, app.publicId)).consecutiveFailures).toBe(0)
  })

  it("sends the event to every address the app gave for it", async () => {
    const p = await platform()
    const urls = [HOOK, "https://other.example/hooks"]
    await installPrivateApp(
      p,
      {
        name: "Two",
        permissions: [],
        installedByAdminId: ADMIN_ID,
        webhooks: urls.map((url) => ({ topic: "order.placed", url })),
      },
      NOW,
    )
    expect(await enqueue(p)).toBe(2)
    const { calls, fetchImpl } = fakeFetch(200)
    await runOutboxOnce(p, handler(fetchImpl), { now: NOW })
    expect(calls.map((call) => call.url).sort()).toEqual([...urls].sort())
  })

  it("signs with the old and the new secret for a day after a renewal", async () => {
    const p = await platform()
    const { app, webhookSecret: old } = await install(p, true)
    const input = { publicId: app.publicId, adminUserId: ADMIN_ID }
    const { secret } = await rotateWebhookSecret(p, input, NOW)
    expect(secret).not.toBe(old)

    const accepted = async (now: number) => {
      await enqueue(p)
      const { calls, fetchImpl } = fakeFetch(200)
      const deliver = createDeliverWebhook({
        fetch: fetchImpl,
        resolve: PUBLIC_RESOLVE,
        clock: () => now,
      })
      await deliver(job(app.id), { platform: p, now })
      const init = calls[0]?.init
      const header = new Headers(init?.headers).get("X-Openmers-Signature") ?? ""
      const check = (key: string) => verifySignature(header, String(init?.body), key, now)
      return [await check(old ?? ""), await check(secret)]
    }
    expect(await accepted(NOW)).toEqual([true, true])
    expect(await accepted(NOW + WEBHOOK_SECRET_OVERLAP_MS)).toEqual([false, true])
  })

  it("fails with the outbox backoff and bumps the counter on 500", async () => {
    const p = await platform()
    const { app } = await install(p, true)
    await enqueue(p)
    const { fetchImpl } = fakeFetch(500)
    const counters = await runOutboxOnce(p, handler(fetchImpl), { now: NOW })
    expect(counters.failed).toBe(1)

    const [row] = await p.db.select().from(outbox)
    expect(row?.status).toBe("failed")
    expect(row?.nextAttemptAt).toBe(NOW + 60_000)
    expect(row?.lastError).toContain("HTTP 500")
    expect((await appRow(p, app.publicId)).consecutiveFailures).toBe(1)
  })

  it("treats a redirect as a failure", async () => {
    const p = await platform()
    await install(p, true)
    await enqueue(p)
    const { fetchImpl } = fakeFetch(302)
    expect(await runOutboxOnce(p, handler(fetchImpl), { now: NOW })).toMatchObject({ failed: 1 })
    const [row] = await p.db.select().from(outbox)
    expect(row?.status).toBe("failed")
  })

  it("resets the failure counter on 2xx", async () => {
    const p = await platform()
    const { app } = await install(p, true)
    await p.atomic([
      p.db
        .update(appInstallations)
        .set({ consecutiveFailures: 5 })
        .where(eq(appInstallations.id, app.id))
        .toSQL(),
    ])
    await enqueue(p)
    const { fetchImpl } = fakeFetch(204)
    await runOutboxOnce(p, handler(fetchImpl), { now: NOW })
    expect((await appRow(p, app.publicId)).consecutiveFailures).toBe(0)
  })

  it("suspends after 20 consecutive failures and stops enqueueing", async () => {
    const p = await platform()
    const { app } = await install(p, true)
    const deliver = createDeliverWebhook({
      fetch: fakeFetch(500).fetchImpl,
      resolve: PUBLIC_RESOLVE,
    })
    const ctx = { platform: p, now: NOW }
    for (let i = 0; i < 20; i += 1) {
      await expect(deliver(job(app.id), ctx)).rejects.toThrow("HTTP 500")
    }
    const suspended = await appRow(p, app.publicId)
    expect(suspended.consecutiveFailures).toBe(20)
    expect(suspended.webhooksSuspendedAt).toBe(NOW)

    const audits = await p.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "apps:webhooks_suspended"))
    expect(audits).toHaveLength(1)
    expect(await enqueue(p, "order.placed")).toBe(0)
  })

  it("requeues a dead row to pending with attempts 0", async () => {
    const p = await platform()
    await install(p, true)
    await enqueue(p)
    await p.atomic([p.db.update(outbox).set({ status: "dead", attempts: 10 }).toSQL()])
    const [dead] = await p.db.select().from(outbox)
    if (!dead) throw new Error("no row")
    expect(await requeueDead(p, dead.publicId, NOW + 1)).toBe("requeued")
    const [row] = await p.db.select().from(outbox)
    expect(row).toMatchObject({ status: "pending", attempts: 0, lastError: null })
  })
})
