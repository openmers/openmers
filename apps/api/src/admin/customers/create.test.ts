import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { NOW } from "../products/__testing__/harness"
import { crmSetup } from "./__testing__/crm"
import { withAdmin } from "./anonymize.testUtils"

afterEach(closeAll)

type Setup = Awaited<ReturnType<typeof crmSetup>>

function policy(t: Setup, condition: Record<string, unknown>) {
  t.h.sqlite.write
    .prepare(
      `INSERT INTO access_policies
         (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
       VALUES ('pol_create_scope', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
    )
    .run(t.crmId, JSON.stringify(condition), NOW, NOW)
}

const row = (t: Setup, sql: string, ...args: unknown[]) =>
  t.h.sqlite.write.prepare(sql).get(...args) as Record<string, unknown> | undefined

describe("admin customers create", () => {
  it("creates a channel-linked customer with no account or consent, audited once", async () => {
    const t = await crmSetup()
    const r = await t.asCrm("create", {
      email: "New.Person@Example.com",
      firstName: "Ada",
      lastName: "",
    })
    expect(r.status).toBe(200)
    const id = r.body.id as string
    expect(id).toMatch(/^cus_/)
    expect(row(t, "SELECT * FROM customers WHERE public_id = ?", id)).toMatchObject({
      email: "New.Person@Example.com",
      email_normalized: "new.person@example.com",
      first_name: "Ada",
      last_name: null,
      source: "admin",
      state: "active",
      user_id: null,
      created_by: t.crmId,
    })
    const channels = t.h.sqlite.write
      .prepare(
        `SELECT cc.channel_id FROM customer_channels cc JOIN customers c ON c.id = cc.customer_id
         WHERE c.public_id = ?`,
      )
      .all(id)
    expect(channels).toEqual([{ channel_id: t.wholesale }])
    expect(row(t, "SELECT count(*) AS n FROM consents")?.n).toBe(0)
    expect(
      row(
        t,
        "SELECT count(*) AS n FROM audit_log WHERE action = 'customers:create' AND entity_public_id = ?",
        id,
      )?.n,
    ).toBe(1)
    expect((await t.asCrm("get", { id })).status).toBe(200)
  })

  it("refuses an e-mail already in use with CONFLICT", async () => {
    const t = await crmSetup()
    t.customer("cus_taken", [t.main])
    const r = await t.asCrm("create", { email: "CUS_TAKEN@example.com" })
    expect(r.status).toBe(409)
    expect(r.body.code).toBe("CONFLICT")
    expect(row(t, "SELECT count(*) AS n FROM customers")?.n).toBe(1)
    expect(row(t, "SELECT count(*) AS n FROM audit_log WHERE action = 'customers:create'")?.n).toBe(
      0,
    )
  })

  it("refuses a customer outside the admin's record policy and writes nothing", async () => {
    const t = await crmSetup()
    policy(t, { assigned_to: t.crmId })
    const r = await t.asCrm("create", { email: "outside@example.com" })
    expect(r.status).toBe(403)
    expect(row(t, "SELECT count(*) AS n FROM customers")?.n).toBe(0)
    expect(row(t, "SELECT count(*) AS n FROM customer_channels")?.n).toBe(0)
    expect(row(t, "SELECT count(*) AS n FROM audit_log WHERE action = 'customers:create'")?.n).toBe(
      0,
    )
  })

  it("allows a create the record policy covers", async () => {
    const t = await crmSetup()
    policy(t, { channel: t.wholesale })
    expect((await t.asCrm("create", { email: "inside@example.com" })).status).toBe(200)
  })

  it("rejects a malformed phone with a validation error", async () => {
    const t = await crmSetup()
    const r = await t.asCrm("create", { email: "bad-phone@example.com", phone: "abc" })
    expect(r.status).toBe(400)
    expect(r.body.code).toBe("BAD_REQUEST")
    const issues = (r.body.data as { issues: { path: string[] }[] }).issues
    expect(issues[0]?.path).toEqual(["phone"])
    expect(row(t, "SELECT count(*) AS n FROM customers")?.n).toBe(0)
  })

  it("requires customers:write", async () => {
    const { h, restricted } = await withAdmin(["customers:read"])
    if (!restricted) throw new Error("restricted admin missing")
    const rc = h.client()
    expect((await rc.call("admin/auth/login", restricted)).status).toBe(200)
    expect((await rc.call("admin/customers/create", { email: "nope@example.com" })).status).toBe(
      403,
    )
    expect(h.one<number>("SELECT count(*) FROM customers WHERE source = 'admin'")).toBe(0)
  })
})
