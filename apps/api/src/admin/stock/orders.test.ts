import { describe, expect, it } from "vitest"
import { scopedAdmin } from "../products/__testing__/scopedAdmin"

describe("admin stock orders", () => {
  it("creates, sends and receives a transfer; a scoped admin cannot order hidden products", async () => {
    const { owner, scoped, visible, hidden } = await scopedAdmin(["stock:read", "stock:write"])
    const place = async (name: string) => {
      const res = await owner.stock.locations.create.$post({ json: { name, channelPriority: 0 } })
      return ((await res.json()) as { publicId: string }).publicId
    }
    const [from, to] = [await place("Depot"), await place("Shop")]
    await owner.stock.levels.adjust.$post({
      json: { variantPublicId: visible.variant, locationPublicId: from, delta: 5 },
    })
    const draft = (variantPublicId: string) => ({
      kind: "transfer" as const,
      sourceLocationPublicId: from,
      locationPublicId: to,
      items: [{ variantPublicId, quantity: 3 }],
    })
    const refused = await scoped.stockOrders.create.$post({ json: draft(hidden.variant) })
    expect(refused.status).toBe(404)

    const created = await scoped.stockOrders.create.$post({ json: draft(visible.variant) })
    expect(created.status).toBe(200)
    const { id } = (await created.json()) as { id: string }
    expect((await scoped.stockOrders.send.$post({ json: { id, version: 0 } })).status).toBe(200)
    const received = await scoped.stockOrders.receive.$post({
      json: { id, version: 1, items: [{ variantPublicId: visible.variant, received: 3 }] },
    })
    expect(await received.json()).toEqual({ ok: true, status: "closed" })

    const list = await scoped.stockOrders.list.$post({ json: { kind: "transfer" } })
    expect(await list.json()).toMatchObject({
      items: [{ number: "TR-1", from: "Depot", location: "Shop", units: 3, done: 3 }],
    })
    const levels = await owner.stock.levels.get.$post({
      json: { variantPublicId: visible.variant },
    })
    const rows = (await levels.json()) as { location: string; onHand: number }[]
    expect(rows.find((row) => row.location === to)?.onHand).toBe(3)
  })

  it("refuses a purchase order with a source location and keeps suppliers", async () => {
    const { owner, visible } = await scopedAdmin(["stock:read"])
    const supplier = await owner.suppliers.create.$post({ json: { name: "Acme" } })
    expect(supplier.status).toBe(200)
    const res = await owner.stockOrders.create.$post({
      json: {
        kind: "purchase",
        sourceLocationPublicId: "loc_x",
        locationPublicId: "loc_y",
        items: [{ variantPublicId: visible.variant, quantity: 1 }],
      },
    })
    expect(res.status).toBe(400)
    expect(await (await owner.suppliers.list.$post({ json: {} })).json()).toMatchObject({
      items: [{ name: "Acme", version: 0 }],
    })
  })
})
