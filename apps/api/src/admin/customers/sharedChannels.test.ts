import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { crmSetup as setup } from "./__testing__/crm"

afterEach(closeAll)

describe("customers shared across channels", () => {
  it("refuses writes on a customer also linked to a channel the admin cannot manage", async () => {
    const { asCrm, asOwner, customer, state, wholesale, main } = await setup()
    customer("cus_shared", [wholesale, main])
    customer("cus_own", [wholesale])
    customer("cus_own_two", [wholesale])
    customer("cus_hidden", [main])

    for (const [path, input] of [
      ["disable", { id: "cus_shared" }],
      ["enable", { id: "cus_shared" }],
      ["anonymize", { id: "cus_shared" }],
      ["setLegalHold", { id: "cus_shared", on: true }],
      ["merge", { keepId: "cus_own", mergeId: "cus_shared" }],
      ["merge", { keepId: "cus_shared", mergeId: "cus_own" }],
    ] as const) {
      const r = await asCrm(path, input)
      expect(r.status, path).toBe(403)
      expect(r.body.message).toBe("customer also belongs to channels you cannot manage")
    }
    expect(state("cus_shared")).toBe("active")

    expect((await asCrm("disable", { id: "cus_hidden" })).status).toBe(404)
    expect((await asCrm("merge", { keepId: "cus_own", mergeId: "cus_hidden" })).status).toBe(404)
    expect((await asCrm("disable", { id: "cus_own" })).status).toBe(200)
    expect(state("cus_own")).toBe("disabled")
    expect((await asCrm("merge", { keepId: "cus_own_two", mergeId: "cus_own" })).status).not.toBe(
      403,
    )
    expect((await asOwner("customers/disable", { id: "cus_shared" })).status).toBe(200)
  })

  it("applies the all-linked-channels rule to bounce, notes and tags, and flags the profile", async () => {
    const { asCrm, customer, wholesale, main } = await setup()
    customer("cus_shared", [wholesale, main])
    customer("cus_own", [wholesale])

    for (const [path, input] of [
      ["clearBounce", { id: "cus_shared" }],
      ["notes/add", { customerId: "cus_shared", body: "hello" }],
      ["tags/add", { customerId: "cus_shared", tag: "vip" }],
      ["tags/remove", { customerId: "cus_shared", tag: "vip" }],
    ] as const) {
      expect((await asCrm(path, input)).status, path).toBe(403)
    }
    expect((await asCrm("notes/list", { customerId: "cus_shared" })).status).toBe(200)
    expect((await asCrm("get", { id: "cus_shared" })).body.manageable).toBe(false)
    expect((await asCrm("get", { id: "cus_own" })).body.manageable).toBe(true)
    expect((await asCrm("tags/add", { customerId: "cus_own", tag: "vip" })).status).toBe(200)

    const bulk = await asCrm("tags/bulk", {
      tag: "b2b",
      action: "add",
      customerIds: ["cus_own", "cus_shared"],
    })
    expect(bulk.body).toEqual({ changed: 1, unchanged: 0, missing: 0, skipped: 1 })
  })

  it("refuses a tag rename that reaches a shared customer and counts unknown bulk ids as missing", async () => {
    const { h, asCrm, customer, wholesale, main } = await setup()
    const tag = (id: number, name: string) =>
      h.sqlite.write
        .prepare("INSERT INTO customer_tags (customer_id, tag) VALUES (?, ?)")
        .run(id, name)
    tag(customer("cus_shared", [wholesale, main]), "vip")
    tag(customer("cus_own", [wholesale]), "solo")
    tag(customer("cus_hidden", [main]), "solo")

    const refused = await asCrm("tags/rename", { from: "VIP", to: "gold" })
    expect(refused.status).toBe(403)
    expect(refused.body.message).toBe("customer also belongs to channels you cannot manage")
    expect((await asCrm("tags/rename", { from: "solo", to: "gold" })).body).toEqual({
      changed: 1,
      skipped: 0,
    })

    const bulk = await asCrm("tags/bulk", {
      tag: "b2b",
      action: "add",
      customerIds: ["cus_own", "cus_own", "cus_hidden", "cus_unknown", "cus_shared"],
    })
    expect(bulk.body).toEqual({ changed: 1, unchanged: 0, missing: 2, skipped: 1 })
  })
})
