import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { crmSetup } from "../customers/__testing__/crm"

afterEach(closeAll)

describe("admin record field endpoints", () => {
  it("follows the record's own permission, channel and scope", async () => {
    const t = await crmSetup()
    t.customer("cus_mine", [t.wholesale])
    t.customer("cus_main", [t.main])
    for (const entity of ["customer", "company", "collection"]) {
      const made = await t.asOwner("fieldDefinitions/create", {
        entity,
        name: "Rank",
        type: "integer",
      })
      expect(made.status).toBe(200)
    }
    const set = (entity: string, id: string, rank: unknown = 3) =>
      t.crmCall("recordFields/set", { entity, id, values: { rank } })

    expect(await set("customer", "cus_mine")).toMatchObject({
      status: 200,
      body: { values: { rank: 3 } },
    })
    expect((await set("customer", "cus_mine", "x")).status).toBe(400)
    expect((await set("customer", "cus_main")).status).toBe(404)
    // no products permission, and companies belong to every channel
    expect((await set("collection", "col_x")).status).toBe(403)
    expect((await set("company", "cmp_x")).status).toBe(403)
    expect((await set("order", "ord_x")).status).toBe(403)

    const read = await t.crmCall("recordFields/get", { entity: "customer", id: "cus_mine" })
    expect(read.body).toEqual({ values: { rank: 3 } })
    // a channel admin sees the fields but cannot change what every channel shares
    expect((await t.crmCall("fieldDefinitions/list", {})).status).toBe(200)
    expect(
      (await t.crmCall("fieldDefinitions/create", { entity: "page", name: "A", type: "text" }))
        .status,
    ).toBe(403)
  })
})
