import { afterEach, expect, it } from "vitest"
import { closeAll, harness, NOW } from "../admin/agent/__testing__/harness"

afterEach(closeAll)

it("takes bounces and complaints at the secret address only", async () => {
  const h = await harness()
  const one = (sql: string) => h.sqlite.write.prepare(sql).pluck().get()
  h.sqlite.write
    .prepare(
      `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
       VALUES ('cus_1', 'ada@x.test', 'ada@x.test', 'admin', ?, ?)`,
    )
    .run(NOW, NOW)
  const id = one("SELECT id FROM customers")
  h.sqlite.write
    .prepare(
      `INSERT INTO consents (customer_id, channel, purpose, status, source, created_at)
       VALUES (?, 'email', 'marketing', 'granted', 'account', ?)`,
    )
    .run(id, NOW - 1)

  const made = await h.call("notifications/service/events", {})
  const url = new URL(made.body.url)
  const post = (path: string, body: unknown) =>
    h.app.request(`${url.origin}${path}`, { method: "POST", body: JSON.stringify(body) })
  const complaint = { RecordType: "SpamComplaint", Email: "Ada@x.test" }
  const bounce = { RecordType: "Bounce", Type: "HardBounce", Email: "Ada@x.test" }

  expect((await post("/hooks/email/wrong", bounce)).status).toBe(404)
  expect(one("SELECT email_bounced_at FROM customers")).toBeNull()

  expect((await post(url.pathname, complaint)).status).toBe(200)
  expect(one("SELECT status FROM consents ORDER BY id DESC LIMIT 1")).toBe("withdrawn")
  expect(one("SELECT email_bounced_at FROM customers")).toBeNull()

  expect((await post(url.pathname, bounce)).status).toBe(200)
  expect(one("SELECT email_bounced_at FROM customers")).toBe(NOW)
  expect((await post(url.pathname, "not an event")).status).toBe(200)
})
