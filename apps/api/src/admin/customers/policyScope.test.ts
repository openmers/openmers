import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { NOW } from "../products/__testing__/harness"
import { crmSetup } from "./__testing__/crm"

afterEach(closeAll)

async function setup() {
  const t = await crmSetup()
  t.h.sqlite.write
    .prepare(
      `INSERT INTO access_policies
         (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
       VALUES ('pol_customer_scope', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
    )
    .run(t.crmId, JSON.stringify({ assigned_to: t.crmId }), NOW, NOW)
  const mine = t.customer("cus_mine", [t.wholesale], t.crmId)
  const other = t.customer("cus_other", [t.wholesale])
  for (const id of [mine, other]) {
    t.h.sqlite.write
      .prepare("INSERT INTO customer_tags (customer_id, tag) VALUES (?, 'vip')")
      .run(id)
  }
  return t
}

describe("customers record policy", () => {
  it("hides customers outside the policy from list and tag counts", async () => {
    const { asCrm, asOwner } = await setup()
    const list = await asCrm("list", {})
    expect((list.body.items as { id: string }[]).map((c) => c.id)).toEqual(["cus_mine"])
    expect((await asCrm("tags/list", {})).body.items).toEqual([{ tag: "vip", customerCount: 1 }])
    expect((await asCrm("tags/rename", { from: "vip", to: "gold" })).status).toBe(403)
    const owner = await asOwner("customers/list", {})
    expect(owner.status).toBe(200)
  })

  it("answers NOT_FOUND on every customer route outside the policy", async () => {
    const { asCrm, state } = await setup()
    for (const [path, input] of [
      ["get", { id: "cus_other" }],
      ["exportData", { id: "cus_other" }],
      ["mergePreview", { keepId: "cus_mine", mergeId: "cus_other" }],
      ["merge", { keepId: "cus_mine", mergeId: "cus_other" }],
      ["anonymize", { id: "cus_other" }],
      ["disable", { id: "cus_other" }],
      ["enable", { id: "cus_other" }],
      ["setLegalHold", { id: "cus_other", on: true }],
      ["clearBounce", { id: "cus_other" }],
      ["notes/list", { customerId: "cus_other" }],
      ["notes/add", { customerId: "cus_other", body: "hello" }],
      ["notes/update", { customerId: "cus_other", id: 1, body: "hello" }],
      ["notes/delete", { customerId: "cus_other", id: 1 }],
      ["notes/pin", { customerId: "cus_other", id: 1 }],
      ["tags/add", { customerId: "cus_other", tag: "x" }],
      ["tags/remove", { customerId: "cus_other", tag: "vip" }],
    ] as const) {
      expect((await asCrm(path, input)).status, path).toBe(404)
    }
    expect(state("cus_other")).toBe("active")

    const bulk = await asCrm("tags/bulk", {
      tag: "b2b",
      action: "add",
      customerIds: ["cus_mine", "cus_other"],
    })
    expect(bulk.body).toEqual({ changed: 1, unchanged: 0, missing: 1, skipped: 0 })
    expect((await asCrm("get", { id: "cus_mine" })).body.manageable).toBe(true)
  })
})
