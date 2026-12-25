import { openTestDb } from "@openmers/test-utils"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createFakeD1, type FakeD1 } from "./platform/cloudflare/fakeD1"
import * as entry from "./worker"
import worker, { type WorkerEnv } from "./worker"
import { BOOKMARK_COOKIE, BOOKMARK_HEADER } from "./worker/bookmark"

vi.mock("./worker/loadRates", () => ({ loadRates: () => Promise.reject(new Error("offline")) }))

const SECRET = "test-auth-secret-0123456789abcdef0123"
const NOW = 1_700_000_000_000
const HOST = "shop.test"

let fake: FakeD1 | undefined

afterEach(() => {
  fake?.close()
  fake = undefined
})

/** Real migrations plus one channel: health resolution needs the channel tables. */
function migratedD1(): FakeD1 {
  const database = openTestDb()
  database.exec(`
    INSERT INTO channels (public_id, code, default_currency, currencies, default_lang, langs,
      created_at, updated_at)
    VALUES ('chn_0000000001', 'main', 'USD', '["USD"]', 'en', '["en"]', ${NOW}, ${NOW});
    INSERT INTO channel_domains (channel_id, domain, is_primary, created_at, updated_at)
    VALUES (1, '${HOST}', 1, ${NOW}, ${NOW});
  `)
  if (!fake) fake = createFakeD1({ database, withSession: true })
  return fake
}

function env(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    DB: migratedD1().binding,
    OPENMERS_AUTH_SECRET: SECRET,
    OPENMERS_PUBLIC_URL: `https://${HOST}`,
    ...overrides,
  }
}

function request(path = "/api/health", headers: Record<string, string> = {}): Request {
  return new Request(`https://${HOST}${path}`, { headers })
}

describe("worker entry point", () => {
  it("exports only the handler and the Durable Object (the runtime rejects other values)", () => {
    expect(Object.keys(entry)).toEqual(["AgentRoom", "default"])
  })

  it("serves the health path through the app", async () => {
    const response = await worker.fetch(request(), env())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, channel: "main" })
  })

  it("keeps the shop up when the mail settings are incomplete", async () => {
    const response = await worker.fetch(request(), env({ OPENMERS_RESEND_API_KEY: "re_test" }))
    expect(response.status).toBe(200)
  })

  it("serves public objects of the bucket and keeps private ones behind a signed link", async () => {
    const objects: Record<string, string> = {
      "public/a.png": "png",
      "public/a.html": "<script>1</script>",
      "private/b.pdf": "secret",
    }
    const MEDIA = {
      get: async (key: string) =>
        key in objects
          ? {
              key,
              size: objects[key]?.length ?? 0,
              httpMetadata: { contentType: "text/html" },
              body: new Response(objects[key]).body,
            }
          : null,
    } as unknown as WorkerEnv["MEDIA"]
    const get = (path: string) => worker.fetch(request(path), env({ MEDIA }))
    const image = await get("/storage/public/a.png")
    expect(image.status).toBe(200)
    expect(image.headers.get("content-type")).toBe("image/png")
    expect(image.headers.get("cache-control")).toContain("immutable")
    expect(await image.text()).toBe("png")
    // an uploaded page never runs on the API's origin
    expect((await get("/storage/public/a.html")).headers.get("content-type")).toBeNull()
    expect((await get("/storage/private/b.pdf")).status).toBe(403)
    expect((await get("/storage/private/b.pdf?expires=9999999999999&sig=00")).status).toBe(403)
    expect((await get("/storage/public/missing.png")).status).toBe(404)
  })

  it("reads the bookmark from a header or cookie and writes the observed one back", async () => {
    const first = await worker.fetch(
      request("/api/catalog/none", { [BOOKMARK_HEADER]: "bm-in" }),
      env(),
    )
    expect(first.headers.get(BOOKMARK_HEADER)).toBe("bm-1")
    expect(first.headers.get("set-cookie")).toContain(`${BOOKMARK_COOKIE}=bm-1`)

    const second = await worker.fetch(
      request("/api/catalog/none", { cookie: `${BOOKMARK_COOKIE}=bm-1` }),
      env(),
    )
    expect(second.headers.get(BOOKMARK_HEADER)).toBe("bm-2")
    expect(second.headers.get("set-cookie")).toContain(`${BOOKMARK_COOKIE}=bm-2`)
  })

  it("answers a missing D1 binding with a clear 500 JSON instead of crashing", async () => {
    const response = await worker.fetch(request(), { OPENMERS_AUTH_SECRET: SECRET })
    expect(response.status).toBe(500)
    expect(response.headers.get("content-type")).toContain("application/json")
    const body = (await response.json()) as { error: string; message: string }
    expect(body.error).toBe("CONFIGURATION")
    expect(body.message).toMatch(/D1 binding/)
  })

  it("runs one outbox tick from the queue handler", async () => {
    const d1 = migratedD1()
    d1.sqlite
      .prepare(
        `INSERT INTO outbox (public_id, kind, event, payload, status, priority, next_attempt_at,
           created_at, updated_at) VALUES (?, 'reindex', 'product.changed', ?, 'pending', 0, 0, ?, ?)`,
      )
      .run("evt_0000000001", JSON.stringify({ product: "prod_missing" }), NOW, NOW)

    await worker.queue({ messages: [{}] }, env())

    const row = d1.sqlite
      .prepare("SELECT status FROM outbox WHERE public_id = ?")
      .get("evt_0000000001") as { status: string }
    expect(row.status).toBe("sent")
  })

  it("wakes the job consumer after a request that queued a job, and only then", async () => {
    const send = vi.fn(async (_message: unknown) => undefined)
    const waiting: Promise<unknown>[] = []
    const ctx = { waitUntil: (promise: Promise<unknown>) => void waiting.push(promise) }
    const jar: string[] = []
    const call = async (path: string, input: unknown) => {
      const headers = { "content-type": "application/json", cookie: jar.join("; ") }
      const init = { method: "POST", headers, body: JSON.stringify(input) }
      const res = await worker.fetch(
        new Request(`https://${HOST}/rpc/${path}`, init),
        env({ JOBS: { send } }),
        ctx,
      )
      for (const cookie of res.headers.getSetCookie()) jar.push(cookie.split(";")[0] ?? "")
      expect(res.status, path).toBe(200)
    }
    const owner = { email: "owner@example.com", password: crypto.randomUUID() }
    await call("admin/setup/create", { ...owner, name: "Owner" })
    await call("admin/auth/login", owner)
    await Promise.all(waiting)
    send.mockClear()
    await call("admin/products/list", {})
    await Promise.all(waiting)
    expect(send).not.toHaveBeenCalled()

    await call("admin/products/create", {
      status: "active",
      translations: [{ lang: "en", name: "Shirt", slug: "shirt" }],
      variants: [{ sku: "S-1", taxCategoryCode: "standard" }],
    })
    await Promise.all(waiting)
    expect(send).toHaveBeenCalledOnce()
  })

  it("asks for another run when a batch was full", async () => {
    const d1 = migratedD1()
    const insert = d1.sqlite.prepare(
      `INSERT INTO outbox (public_id, kind, event, payload, status, priority, next_attempt_at,
         created_at, updated_at) VALUES (?, 'reindex', 'product.changed', ?, 'pending', 0, 0, ?, ?)`,
    )
    for (let i = 0; i < 25; i++) insert.run(`evt_${i}`, JSON.stringify({ product: "p" }), NOW, NOW)
    const send = vi.fn(async (_message: unknown) => undefined)
    const JOBS = { send }
    await worker.queue({ messages: [{}] }, env({ JOBS }))
    expect(send).toHaveBeenCalledOnce()
    await worker.queue({ messages: [{}] }, env({ JOBS }))
    expect(send).toHaveBeenCalledOnce()
    const left = d1.sqlite.prepare("SELECT COUNT(*) AS n FROM outbox WHERE status <> 'sent'").get()
    expect(left).toEqual({ n: 0 })
  })

  it("sends queued e-mail through Resend when its key and sender are set", async () => {
    const d1 = migratedD1()
    d1.sqlite
      .prepare(
        `INSERT INTO outbox (public_id, kind, event, payload, status, priority, next_attempt_at,
           created_at, updated_at) VALUES (?, 'notify', 'customer.password_reset', ?, 'pending', 0, 0, ?, ?)`,
      )
      .run(
        "evt_0000000002",
        JSON.stringify({ email: "ada@example.com", token: "t0", url: "https://shop.test/reset" }),
        NOW,
        NOW,
      )
    const send = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ id: "mail_1" }))
    vi.stubGlobal("fetch", send)
    const mail = { OPENMERS_RESEND_API_KEY: "re_test", OPENMERS_EMAIL_FROM: "shop@example.com" }
    await worker.queue({ messages: [{}] }, env(mail))
    vi.unstubAllGlobals()

    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0]?.[0]).toBe("https://api.resend.com/emails")
    expect(JSON.parse(String(send.mock.calls[0]?.[1].body))).toMatchObject({
      from: "shop@example.com",
      to: ["ada@example.com"],
    })
    expect(d1.sqlite.prepare("SELECT status, provider_id FROM notification_log").all()).toEqual([
      { status: "sent", provider_id: "mail_1" },
    ])
  })

  it("runs one maintenance tick from the scheduled handler", async () => {
    const d1 = migratedD1()
    await worker.scheduled({ scheduledTime: NOW, cron: "*/5 * * * *" }, env())
    const row = d1.sqlite.prepare("SELECT COUNT(*) AS n FROM scheduled_runs").get() as { n: number }
    expect(row.n).toBeGreaterThan(0)
  })

  it("still runs maintenance when the agent cron tick fails", async () => {
    const d1 = migratedD1()
    // Hiding the agents table makes the agent tick throw.
    d1.sqlite.exec("ALTER TABLE agents RENAME TO agents_hidden")
    await worker.scheduled({ scheduledTime: NOW, cron: "*/5 * * * *" }, env())
    const row = d1.sqlite.prepare("SELECT COUNT(*) AS n FROM scheduled_runs").get() as { n: number }
    expect(row.n).toBeGreaterThan(0)
  })
})
