import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"
import { crmSetup } from "./__testing__/crm"

afterEach(closeAll)

const rule = { all: [{ field: "source", op: "in", value: ["checkout"] }] }
const ids = (body: Record<string, unknown>) =>
  (body.sample as { id: string }[]).map((c) => c.id).sort()

async function setup() {
  const t = await crmSetup()
  t.customer("cus_own", [t.wholesale], t.crmId)
  t.customer("cus_shared", [t.wholesale, t.main])
  t.customer("cus_hidden", [t.main])
  return t
}

describe("customer groups previewRule", () => {
  it("previews only customers of the request channel", async () => {
    const { asCrm, asOwner } = await setup()
    const crm = await asCrm("groups/previewRule", { rule })
    expect(crm.status).toBe(200)
    expect(crm.body.count).toBe(2)
    expect(ids(crm.body)).toEqual(["cus_own", "cus_shared"])

    const owner = await asOwner("customers/groups/previewRule", { rule })
    expect(owner.body.count).toBe(2)
    expect(ids(owner.body)).toEqual(["cus_hidden", "cus_shared"])
  })

  it("refuses a channel-bound admin on another channel and an admin without customers:read", async () => {
    const { h, send, asB } = await setup()
    const login = await h.call("auth/login", {
      email: "wholesale-crm@example.com",
      password: "wholesale-crm-123",
    })
    const other = await send(
      "customers/groups/previewRule",
      { rule },
      { cookie: pair(cookieOf(login)), "x-openmers-channel": "main" },
    )
    expect(other.status).toBe(403)
    expect(other.body.count).toBeUndefined()
    expect((await asB("customers/groups/previewRule", { rule })).status).toBe(403)
  })

  it("narrows the preview to the record policy", async () => {
    const t = await setup()
    t.h.sqlite.write
      .prepare(
        `INSERT INTO access_policies
           (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
         VALUES ('pol_customer_scope', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
      )
      .run(t.crmId, JSON.stringify({ assigned_to: t.crmId }), NOW, NOW)
    const r = await t.asCrm("groups/previewRule", { rule })
    expect(r.body.count).toBe(1)
    expect(ids(r.body)).toEqual(["cus_own"])
  })

  it("rejects an invalid rule", async () => {
    const { asCrm } = await setup()
    const r = await asCrm("groups/previewRule", { rule: { all: [{ field: "nope" }] } })
    expect(r.status).toBe(400)
  })
})
