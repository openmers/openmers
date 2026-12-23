import { describe, expect, it } from "vitest"
import { scopedAdmin } from "../products/__testing__/scopedAdmin"

async function setup() {
  const s = await scopedAdmin(["stock:read", "stock:write"])
  const res = await s.owner.stock.locations.create.$post({
    json: { name: "Depot", channelPriority: 0 },
  })
  const locationPublicId = ((await res.json()) as { publicId: string }).publicId
  const variantPublicId = s.visible.variant
  return { ...s, locationPublicId, variantPublicId }
}

describe("admin stock history, held back units and counts", () => {
  it("records why and by whom the stock changed, newest first", async () => {
    const { owner, scoped, hidden, locationPublicId, variantPublicId } = await setup()
    const at = { locationPublicId, variantPublicId }
    await owner.stock.levels.adjust.$post({ json: { ...at, delta: 8, reason: "received" } })
    const set = await owner.stock.levels.set.$post({
      json: { ...at, damaged: 2, bin: "B-3", reason: "damaged", note: "Torn" },
    })
    expect(set.status).toBe(200)

    const levels = await owner.stock.levels.get.$post({ json: { variantPublicId } })
    expect(await levels.json()).toMatchObject([
      { onHand: 8, damaged: 2, quality: 0, safety: 0, available: 6, bin: "B-3" },
    ])

    const read = async (cursor?: string) =>
      (await (
        await owner.stock.levels.history.$post({ json: { ...at, limit: 1, cursor } })
      ).json()) as { items: { actorName: string }[]; nextCursor: string | null }
    const first = await read()
    expect(first.items).toMatchObject([
      { kind: "adjustment", onHand: 0, unavailable: 2, reason: "damaged", note: "Torn" },
    ])
    expect(first.items[0]?.actorName).toBeTruthy()
    const second = await read(first.nextCursor ?? "")
    expect(second).toMatchObject({
      items: [{ onHand: 8, unavailable: 0, reason: "received", order: null }],
      nextCursor: null,
    })

    const denied = await scoped.stock.levels.history.$post({
      json: { variantPublicId: hidden.variant },
    })
    expect(denied.status).toBe(404)
  })

  it("counts one warehouse and reports the entries that moved meanwhile", async () => {
    const { owner, scoped, hidden, locationPublicId, variantPublicId } = await setup()
    await owner.stock.levels.adjust.$post({
      json: { locationPublicId, variantPublicId, delta: 5 },
    })
    const count = async (items: object[]) =>
      (await (
        await scoped.stock.levels.count.$post({ json: { locationPublicId, items } as never })
      ).json()) as { ok: boolean; code?: string }[]
    expect(
      (
        await count([
          { variantPublicId, counted: 4, expected: 9 },
          { variantPublicId, counted: 3, expected: 5 },
          { variantPublicId: hidden.variant, counted: 3 },
        ])
      ).map((row) => row.code ?? row.ok),
    ).toEqual(["CONFLICT", true, "NOT_FOUND"])
    const list = await owner.stock.levels.list.$post({ json: { locationPublicId } })
    expect(await list.json()).toMatchObject({
      items: [{ variantId: variantPublicId, onHand: 3, unavailable: 0, bin: null }],
    })
  })
})
