import {
  approveReturn,
  auditReserved,
  cancelFulfillment,
  cancelOrder,
  createFulfillment,
  getOrder,
  receiveReturn,
  requestReturn,
} from "@openmers/core"
import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW } from "../catalog/helpers"
import { seedSettle } from "./settleHelpers"

describeOnTargets("a line no single warehouse can cover", (getDb) => {
  /** Variant `a`: 2 in the first warehouse, 4 in the second; an order of 5 of them. */
  async function ordered() {
    const conn = getDb()
    const s = await seedSettle(conn, { a: 2, b: 0 })
    const run = (text: string, ...args: unknown[]) =>
      Number(conn.prepare(text).run(...args).lastInsertRowid)
    const second = run(
      `INSERT INTO stock_locations (public_id, name, created_at, updated_at)
       VALUES ('loc_second', 'Second', ?, ?)`,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
       VALUES (?, ?, 9, ?, ?)`,
      s.ctx.channel.id,
      second,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO stock_levels (variant_id, location_id, on_hand, created_at, updated_at)
       VALUES (?, ?, 4, ?, ?)`,
      s.ids.a,
      second,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO stock_movements (variant_id, location_id, kind, quantity, units, ref_type, ref_id,
         created_at) VALUES (?, ?, 'adjustment', 4, 4, 'manual', 1, ?)`,
      s.ids.a,
      second,
      NOW,
    )
    /** `[on hand, reserved]` of the first and the second warehouse. */
    const stock = () =>
      conn
        .prepare(
          "SELECT on_hand, reserved FROM stock_levels WHERE variant_id = ? ORDER BY location_id",
        )
        .raw()
        .all(s.ids.a)
    const { publicId, gross } = await s.reserve({ qty: 5 })
    expect(stock()).toEqual([
      [2, 2],
      [4, 3],
    ])
    const { orderPublicId } = await s.settle(s.paid(publicId, gross))
    conn.prepare("UPDATE order_lines SET fulfillment_type = 'physical'").run()
    const admin = {
      platform: s.p,
      now: NOW,
      actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
      requestId: "req-1",
      channelId: s.ctx.channel.id,
    }
    const line = conn.prepare("SELECT id, public_id FROM order_lines").get() as {
      id: number
      public_id: string
    }
    const ship = (quantity: number) =>
      createFulfillment(admin, { orderPublicId, lines: [{ id: line.id, quantity }] })
    return { conn, s, admin, line, orderPublicId, stock, ship }
  }

  it("is reserved from both, shown to the seller and given back on cancel", async () => {
    const { s, admin, orderPublicId, stock } = await ordered()
    const view = await getOrder(s.p, { orderPublicId, channelId: s.ctx.channel.id })
    expect(view?.lines[0]?.warehouses.map((w) => w.units)).toEqual([2, 3])
    expect((await auditReserved(s.p)).drifts).toEqual([])
    await cancelOrder(admin, { orderPublicId, methodOf: () => undefined })
    expect(stock()).toEqual([
      [2, 0],
      [4, 0],
    ])
  })

  it("ships in parts from each, undoes one part and restocks a return", async () => {
    const { conn, s, admin, line, orderPublicId, stock, ship } = await ordered()
    const first = await ship(1)
    expect(stock()).toEqual([
      [1, 1],
      [4, 3],
    ])
    const second = await ship(2)
    expect(stock()).toEqual([
      [0, 0],
      [3, 2],
    ])
    expect((await auditReserved(s.p)).drifts).toEqual([])
    await cancelFulfillment(admin, { fulfillmentPublicId: first.publicId })
    expect(stock()).toEqual([
      [1, 1],
      [3, 2],
    ])
    const third = await ship(3)
    expect(stock()).toEqual([
      [0, 0],
      [1, 0],
    ])
    for (const id of [second.publicId, third.publicId]) {
      conn
        .prepare(
          "UPDATE fulfillments SET state = 'delivered', delivered_at = ? WHERE public_id = ?",
        )
        .run(NOW, id)
    }
    const ret = await requestReturn(admin, {
      orderPublicId,
      lines: [{ orderLinePublicId: line.public_id, quantity: 4, restockable: true }],
      kind: "other",
    })
    await approveReturn(admin, { returnPublicId: ret.publicId })
    await receiveReturn(admin, { returnPublicId: ret.publicId })
    expect(stock()).toEqual([
      [4, 0],
      [1, 0],
    ])
    expect((await auditReserved(s.p)).drifts).toEqual([])
  })

  it("lets only one of two shipments that chose from the same stock through", async () => {
    const { s, admin, line, orderPublicId, stock } = await ordered()
    let writers = 0
    let release = () => {}
    const bothRead = new Promise<void>((resolve) => {
      release = resolve
    })
    const platform = {
      ...s.p,
      atomic: async (...args: Parameters<typeof s.p.atomic>) => {
        if (++writers === 2) release()
        await bothRead
        return s.p.atomic(...args)
      },
    }
    const ship = () =>
      createFulfillment(
        { ...admin, platform },
        { orderPublicId, lines: [{ id: line.id, quantity: 2 }] },
      )
    const results = await Promise.allSettled([ship(), ship()])
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    expect(stock()).toEqual([
      [0, 0],
      [4, 3],
    ])
  })
})
