import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { cancelOrder } from "../cancel/cancelOrder"
import type { OrderAdminCtx } from "../transitions/transitionOrder"
import { NOW, stockSeed as setup } from "./__testing__/stockSeed"

const cancel = (ctx: OrderAdminCtx) =>
  cancelOrder({ ...ctx, now: NOW + 5 }, { orderPublicId: "ord_st", methodOf: () => undefined })

describeOnTargets("applyAmendment stock", (getDb) => {
  it("reserves an increase and a cancellation releases the amended quantity", async () => {
    const s = await setup(getDb)
    await s.amend([{ kind: "quantity", lineId: "itm_st", quantity: 5 }])
    expect(s.reserved(s.pen)).toBe(5)
    expect(
      s.one("SELECT json_extract(snapshot, '$.allocation[0].quantity') FROM checkout_reservations"),
    ).toBe(5)

    expect((await cancel(s.ctx)).cancelled).toBe(true)
    expect(s.reserved(s.pen)).toBe(0)
  })

  it("releases a decrease and a removal", async () => {
    const s = await setup(getDb)
    await s.amend([{ kind: "quantity", lineId: "itm_st", quantity: 1 }])
    expect(s.reserved(s.pen)).toBe(1)
    expect(
      s.one("SELECT count(*) FROM stock_movements WHERE kind = 'release' AND ref_type = 'order'"),
    ).toBe(1)

    await s.amend([{ kind: "add", variantId: "var_ink", quantity: 3 }], "req_add")
    expect(s.reserved(s.ink)).toBe(3)
    expect(
      s.one("SELECT location_id IS NOT NULL FROM order_lines WHERE variant_id = ?", s.ink),
    ).toBe(1)

    expect((await cancel(s.ctx)).cancelled).toBe(true)
    expect([s.reserved(s.pen), s.reserved(s.ink)]).toEqual([0, 0])
  })

  it("refuses an increase beyond sellable stock without writing", async () => {
    const s = await setup(getDb)
    await expect(
      s.amend([{ kind: "add", variantId: "var_ink", quantity: 11 }]),
    ).rejects.toMatchObject({
      code: "CONFLICT",
    })
    await expect(
      s.amend([{ kind: "quantity", lineId: "itm_st", quantity: 11 }]),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    expect([s.reserved(s.pen), s.reserved(s.ink)]).toEqual([2, 0])
    expect(s.one("SELECT count(*) FROM audit_log WHERE action = 'orders:amend'")).toBe(0)
  })

  it("allocates nothing new from an inactive warehouse but still releases a decrease there", async () => {
    const s = await setup(getDb)
    s.run("UPDATE stock_locations SET active = 0")
    await expect(
      s.amend([{ kind: "add", variantId: "var_ink", quantity: 1 }]),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    await expect(
      s.amend([{ kind: "quantity", lineId: "itm_st", quantity: 3 }]),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    expect([s.reserved(s.pen), s.reserved(s.ink)]).toEqual([2, 0])

    await s.amend([{ kind: "quantity", lineId: "itm_st", quantity: 1 }], "req_down")
    expect(s.reserved(s.pen)).toBe(1)
  })

  it("refuses discounts, fulfillments, late-settled stock and totals below captured money", async () => {
    const s = await setup(getDb)
    const decrease = (requestId: string) =>
      s.amend([{ kind: "quantity", lineId: "itm_st", quantity: 1 }], requestId)
    const refused = async (requestId: string, message: RegExp) => {
      await expect(decrease(requestId)).rejects.toThrow(message)
    }

    const adjustment = s.run(
      `INSERT INTO order_adjustments (order_id, source, amount, target) VALUES (?, 'manual', 100, 'order')`,
      s.order,
    )
    await refused("r1", /discounts/)
    s.run("DELETE FROM order_adjustments WHERE id = ?", adjustment)

    const payment = s.run(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         refunded_amount, external_refunded_amount, created_at, updated_at)
       VALUES ('pay_st', ?, ?, 1500, 'USD', 'authorized', 0, 0, ?, ?)`,
      s.order,
      s.payment,
      NOW,
      NOW,
    )
    await refused("r2", /captured or authorized/)
    s.run("UPDATE payments SET state = 'settled' WHERE id = ?", payment)
    await refused("r3", /captured or authorized/)
    s.run("DELETE FROM payments WHERE id = ?", payment)

    s.run(
      `INSERT INTO stock_movements (variant_id, location_id, kind, quantity, units, ref_type, ref_id,
         created_at) SELECT ?, location_id, 'reservation', 2, 2, 'order', ?, ? FROM order_lines`,
      s.pen,
      s.order,
      NOW,
    )
    await refused("r4", /not held by its reservation/)
    s.run("DELETE FROM stock_movements WHERE ref_type = 'order'")

    const fulfillment = s.run(
      `INSERT INTO fulfillments (public_id, order_id, state, created_at, updated_at)
       VALUES ('ful_st', ?, 'cancelled', ?, ?)`,
      s.order,
      NOW,
      NOW,
    )
    s.run(
      `INSERT INTO fulfillment_lines (fulfillment_id, order_line_id, quantity)
       SELECT ?, id, 1 FROM order_lines`,
      fulfillment,
    )
    await refused("r5", /fulfillments/)
    expect(s.reserved(s.pen)).toBe(2)
  })

  it("raises the low-stock alert for every channel selling from the warehouse", async () => {
    const s = await setup(getDb)
    const threshold = (channelId: number, value: number) =>
      s.run(
        `INSERT INTO settings (scope, scope_id, key, value, created_at, updated_at)
         VALUES ('channel', ?, 'stock.lowStockThreshold', ?, ?, ?)`,
        channelId,
        String(value),
        NOW,
        NOW,
      )
    const other = s.run(
      `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at,
         updated_at) VALUES ('chn_other', 'other', 'USD', '["USD"]', '["en"]', ?, ?)`,
      NOW,
      NOW,
    )
    s.run(
      `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
       SELECT ?, id, 0, ?, ? FROM stock_locations`,
      other,
      NOW,
      NOW,
    )
    threshold(s.ctx.channelId, 1)
    threshold(other, 6)
    // pen sellable 8 → 5: crosses only the other channel's threshold
    await s.amend([{ kind: "quantity", lineId: "itm_st", quantity: 5 }])
    expect(
      s.one(
        "SELECT group_concat(json_extract(payload, '$.channel')) FROM outbox WHERE event = 'stock.low'",
      ),
    ).toBe(String(other))
  })
})
