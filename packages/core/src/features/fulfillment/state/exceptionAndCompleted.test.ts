import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../__testing__/seed"
import { createFulfillment } from "../create/createFulfillment"
import { cancelFulfillment } from "./cancelFulfillment"

describeOnTargets("stock-exception shipments and completed orders", (getDb) => {
  const setup = () => {
    const s = seed(getDb())
    const platform = sqlitePlatform(getDb())
    const ctx = {
      platform,
      now: NOW,
      actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
      requestId: "req-1",
      channelId: s.channel,
    }
    const one = <T>(sql: string, ...args: unknown[]) =>
      getDb()
        .prepare(sql)
        .pluck()
        .get(...args) as T
    const exec = (sql: string, ...args: unknown[]) =>
      getDb()
        .prepare(sql)
        .run(...args)
    const orderPublicId = one<string>("SELECT public_id FROM orders WHERE id = ?", s.order)
    const fulfill = (quantity: number) =>
      createFulfillment(ctx, { orderPublicId, lines: [{ id: s.line, quantity }] })
    const level = () => ({
      onHand: one<number>("SELECT on_hand FROM stock_levels WHERE variant_id = ?", s.variant),
      reserved: one<number>("SELECT reserved FROM stock_levels WHERE variant_id = ?", s.variant),
    })
    // The order reserved nothing; the 5 reserved units belong to other orders.
    const asException = () => exec("UPDATE orders SET stock_exception = 1 WHERE id = ?", s.order)
    return { s, ctx, platform, one, exec, fulfill, level, asException }
  }

  it("ships an exception order from free on-hand without touching reserved", async () => {
    const { fulfill, level, one, asException } = setup()
    asException()
    await fulfill(3)
    expect(level()).toEqual({ onHand: 7, reserved: 5 })
    expect(one<number>("SELECT sum(units) FROM stock_movements WHERE kind = 'sale'")).toBe(-3)
  })

  it("refuses an exception shipment when only reserved units remain", async () => {
    const { exec, s, fulfill, level, one, asException } = setup()
    asException()
    exec("UPDATE stock_levels SET on_hand = 6 WHERE variant_id = ?", s.variant)
    await expect(fulfill(3)).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" })
    expect(level()).toEqual({ onHand: 6, reserved: 5 })
    expect(one<number>("SELECT count(*) FROM fulfillments")).toBe(0)
  })

  it("cancelling an exception shipment restores on_hand only", async () => {
    const { ctx, fulfill, level, one, asException } = setup()
    asException()
    const { publicId } = await fulfill(3)
    await cancelFulfillment(ctx, { fulfillmentPublicId: publicId })
    expect(level()).toEqual({ onHand: 10, reserved: 5 })
    expect(one<number>("SELECT sum(units) FROM stock_movements WHERE kind = 'return'")).toBe(3)
    expect(
      one<number>(
        "SELECT count(*) FROM stock_movements WHERE kind = 'reservation' AND ref_type = 'fulfillment'",
      ),
    ).toBe(0)
  })

  it("normal orders still commit and restore both counters", async () => {
    const { ctx, fulfill, level } = setup()
    const { publicId } = await fulfill(3)
    expect(level()).toEqual({ onHand: 7, reserved: 2 })
    await cancelFulfillment(ctx, { fulfillmentPublicId: publicId })
    expect(level()).toEqual({ onHand: 10, reserved: 5 })
  })

  it("refuses to cancel a shipment of a completed order", async () => {
    const { ctx, s, exec, one, fulfill, level } = setup()
    const { publicId } = await fulfill(3)
    exec("UPDATE orders SET state = 'completed' WHERE id = ?", s.order)
    await expect(cancelFulfillment(ctx, { fulfillmentPublicId: publicId })).rejects.toMatchObject({
      code: "CONFLICT",
    })
    expect(one<string>("SELECT state FROM fulfillments WHERE public_id = ?", publicId)).toBe(
      "pending",
    )
    expect(level()).toEqual({ onHand: 7, reserved: 2 })
  })

  it("the write refuses when the order completes after the read", async () => {
    const { ctx, platform, s, exec, one, fulfill, level } = setup()
    const { publicId } = await fulfill(3)
    let reads = 0
    const racing = {
      ...platform,
      batch: (async (stmts) => {
        const out = await platform.batch(stmts)
        // the order completes right after cancelFulfillment's own reads
        if (++reads === 2) exec("UPDATE orders SET state = 'completed' WHERE id = ?", s.order)
        return out
      }) as typeof platform.batch,
    }
    await expect(
      cancelFulfillment({ ...ctx, platform: racing }, { fulfillmentPublicId: publicId }),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    expect(one<string>("SELECT state FROM fulfillments WHERE public_id = ?", publicId)).toBe(
      "pending",
    )
    expect(level()).toEqual({ onHand: 7, reserved: 2 })
  })
})
