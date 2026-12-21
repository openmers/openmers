import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { buildUsageStatements } from "../../promotions"
import { NOW, stockSeed as setup } from "../edit/__testing__/stockSeed"
import { cancelOrder } from "./cancelOrder"

const methodOf = () => undefined

describeOnTargets("cancelOrder promotion usage", (getDb) => {
  async function seed(withUsage: boolean) {
    const s = await setup(getDb)
    const promo = s.run(
      `INSERT INTO promotions (public_id, name, enabled, priority, usage_limit, per_customer_limit,
         conditions, actions, stackable, used, created_at, updated_at)
       VALUES ('prm_c', 'P', 1, 0, 1, 1, '[]', '[]', 1, ?, ?, ?)`,
      withUsage ? 1 : 0,
      NOW,
      NOW,
    )
    const reservation = s.one("SELECT reservation_id FROM orders")
    if (withUsage) {
      s.run(
        `INSERT INTO promotion_usage (promotion_id, customer_id, email, reservation_id, order_id,
           created_at) VALUES (?, (SELECT customer_id FROM orders), 's@example.com', ?, ?, ?)`,
        promo,
        reservation,
        s.order,
        NOW,
      )
    }
    return { ...s, promo }
  }

  it("returns the usage so a limit-1 coupon works again", async () => {
    const s = await seed(true)
    await cancelOrder(s.ctx, { orderPublicId: "ord_st", methodOf })
    expect(s.one("SELECT used FROM promotions WHERE id = ?", s.promo)).toBe(0)
    expect(s.one("SELECT count(*) FROM promotion_usage")).toBe(0)

    const next = s.run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
         payment_method_id, status, expires_at, created_at, updated_at)
       VALUES ('rsv_next', 0, ?, '{}', ?, 'active', ?, ?, ?)`,
      s.ctx.channelId,
      s.payment,
      NOW + 60_000,
      NOW,
      NOW,
    )
    const usage = buildUsageStatements({
      results: [{ promotionId: s.promo, effective: true }],
      reservationId: next,
      customerId: Number(s.one("SELECT customer_id FROM orders")),
      now: NOW + 2,
    })
    expect(await s.ctx.platform.atomic(usage.statements)).toEqual([1, 1])
  })

  it("a second cancel does not decrement again", async () => {
    const s = await seed(true)
    await cancelOrder(s.ctx, { orderPublicId: "ord_st", methodOf })
    // a later use of the same coupon by another order must stay counted
    s.run("UPDATE promotions SET used = 1 WHERE id = ?", s.promo)
    await expect(cancelOrder(s.ctx, { orderPublicId: "ord_st", methodOf })).rejects.toThrow(
      "order is not open",
    )
    expect(s.one("SELECT used FROM promotions WHERE id = ?", s.promo)).toBe(1)
  })

  it("leaves promotions alone for an order without a coupon", async () => {
    const s = await seed(false)
    s.run("UPDATE promotions SET used = 1 WHERE id = ?", s.promo)
    const result = await cancelOrder(s.ctx, { orderPublicId: "ord_st", methodOf })
    expect(result.cancelled).toBe(true)
    expect(s.one("SELECT used FROM promotions WHERE id = ?", s.promo)).toBe(1)
  })
})
