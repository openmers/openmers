import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { HOST, harness, setupAndLogin } from "../products/__testing__/harness"

type Item = { item: { id: string; key: string } }

describe("admin custom field endpoints", () => {
  it("creates, lists, orders, changes and deletes", async () => {
    const h = await harness()
    const fields = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin.fieldDefinitions
    const create = (name: string) =>
      fields.create.$post({ json: { entity: "product", name, type: "text" } })
    const first = await create("Material")
    expect(first.status).toBe(200)
    const { item } = (await first.json()) as Item
    expect(item).toMatchObject({ key: "material", type: "text" })
    expect((await create("Material")).status).toBe(409)
    const second = ((await (await create("Care")).json()) as Item).item

    const list = async (entity?: "product" | "variant") => {
      const answer = await (await fields.list.$post({ json: { entity } })).json()
      return (answer as { items: { key: string }[] }).items.map((field) => field.key)
    }
    expect(await list()).toEqual(["material", "care"])
    expect(await list("variant")).toEqual([])
    await fields.order.$post({ json: { entity: "product", ids: [second.id, item.id] } })
    expect(await list()).toEqual(["care", "material"])

    const bad = await fields.update.$post({
      json: { id: item.id, patch: { rules: { min: 5, max: 1 } } },
    })
    expect(bad.status).toBe(400)
    expect((await fields.delete.$post({ json: { id: item.id } })).status).toBe(200)
    expect(await list()).toEqual(["care"])
  })

  it("lists the fields of content types together with the rest", async () => {
    const h = await harness()
    const { admin } = rpcTestClient(h.app, HOST, await setupAndLogin(h))
    const { item: type } = (await (
      await admin.contentTypes.create.$post({ json: { name: "Size chart" } })
    ).json()) as { item: { id: `cty_${string}` } }
    const made = await admin.fieldDefinitions.create.$post({
      json: { entity: type.id, name: "Note", type: "text" },
    })
    expect(made.status).toBe(200)
    const { items } = (await (await admin.fieldDefinitions.list.$post({ json: {} })).json()) as {
      items: { entity: string; key: string }[]
    }
    expect(items).toMatchObject([{ entity: type.id, key: "note" }])
  })
})
