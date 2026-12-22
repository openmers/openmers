import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../../fulfillment/__testing__/seed"
import { listOrders } from "./listOrders"

const DAY = 86_400_000

describeOnTargets("listOrders placed-at range", (getDb) => {
  it("keeps from inclusive and to exclusive", async () => {
    const s = seed(getDb())
    getDb()
      .prepare("UPDATE orders SET placed_at = ? WHERE number = '2026-2'")
      .run(NOW + DAY)
    const platform = sqlitePlatform(getDb())
    const numbers = async (range: { from?: number; to?: number }) =>
      (await listOrders(platform, { channelId: s.channel, ...range })).items.map((o) => o.number)

    expect(await numbers({})).toEqual(["2026-2", "2026-1"])
    expect(await numbers({ from: NOW })).toEqual(["2026-2", "2026-1"])
    expect(await numbers({ from: NOW + 1 })).toEqual(["2026-2"])
    expect(await numbers({ to: NOW + DAY })).toEqual(["2026-1"])
    expect(await numbers({ from: NOW, to: NOW })).toEqual([])
    expect(await numbers({ from: NOW + DAY, to: NOW + DAY + 1 })).toEqual(["2026-2"])
  })
})

describeOnTargets("listOrders updatedSince", (getDb) => {
  it("returns only orders changed since the given time and keeps cursor paging", async () => {
    const s = seed(getDb())
    const db = getDb()
    db.prepare("UPDATE orders SET updated_at = ? WHERE number = '2026-1'").run(NOW)
    db.prepare("UPDATE orders SET updated_at = ? WHERE number = '2026-2'").run(NOW - DAY)
    const platform = sqlitePlatform(db)

    const changed = await listOrders(platform, { channelId: s.channel, updatedSince: NOW })
    expect(changed.items.map((o) => o.number)).toEqual(["2026-1"])

    const first = await listOrders(platform, {
      channelId: s.channel,
      updatedSince: NOW - 2 * DAY,
      limit: 1,
    })
    expect(first.items.map((o) => o.number)).toEqual(["2026-2"])
    expect(first.nextCursor).not.toBeNull()

    const second = await listOrders(platform, {
      channelId: s.channel,
      updatedSince: NOW - 2 * DAY,
      limit: 1,
      ...(first.nextCursor ? { cursor: first.nextCursor } : {}),
    })
    expect(second.items.map((o) => o.number)).toEqual(["2026-1"])
    expect(second.nextCursor).toBeNull()
  })
})

describeOnTargets("listOrders toShip", (getDb) => {
  it("keeps open orders that still have something to ship", async () => {
    const s = seed(getDb())
    const db = getDb()
    const platform = sqlitePlatform(db)
    const toShip = async (state: string, fulfillment: string) => {
      db.prepare("UPDATE orders SET state = ?, fulfillment_status = ? WHERE number = '2026-1'").run(
        state,
        fulfillment,
      )
      const page = await listOrders(platform, { channelId: s.channel, toShip: true })
      return page.items.some((o) => o.number === "2026-1")
    }

    expect(await toShip("placed", "unfulfilled")).toBe(true)
    expect(await toShip("placed", "partially_fulfilled")).toBe(true)
    expect(await toShip("placed", "fulfilled")).toBe(false)
    expect(await toShip("cancelled", "unfulfilled")).toBe(false)
    db.prepare("UPDATE orders SET payment_status = 'refunded' WHERE number = '2026-1'").run()
    expect(await toShip("placed", "unfulfilled")).toBe(false)
  })
})
