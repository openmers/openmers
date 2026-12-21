import { addLine, createReservation, releaseReservation, updateLine } from "@openmers/core"
import { describeOnTargets, expectRoundTrips } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW } from "../catalog/helpers"
import { count, level } from "../stock/helpers"
import { prepareCheckout, reserveCart, seedCheckout } from "./helpers"

describeOnTargets("checkout reservation", (getDb) => {
  const setup = async (
    stock: { a: number; b: number },
    limits: { minOrderQtyA?: number; minOrderAmounts?: Record<string, number> } = {},
  ) => {
    const s = await seedCheckout(getDb(), stock, limits)
    const ctx = { platform: s.p, now: NOW }
    const prepare = (cart: string) => prepareCheckout(s.p, s.ctx.channel, cart, s.paymentMethodId)
    const reserve = (cart: string) => reserveCart(s.p, s.ctx.channel, cart, s.paymentMethodId)
    const add = (cart: string, variantPublicId: string, quantity: number) =>
      addLine(ctx, { cartPublicId: cart, variantPublicId, quantity })
    return { ...s, ctx, prepare, reserve, add }
  }
  const reservations = () => count(getDb(), "checkout_reservations")
  const used = (id: number) =>
    getDb().prepare("SELECT used FROM promotions WHERE id = ?").pluck().get(id)

  it("writes reservation, stock reservation, movements, source and snapshot", async () => {
    const s = await setup({ a: 5, b: 5 })
    const cart = s.cart()
    await s.add(cart, s.variants.a, 2)
    await s.add(cart, s.variants.b, 1)
    const input = await s.prepare(cart)
    const { publicId } = await expectRoundTrips(
      s.p,
      (p) => createReservation({ platform: p, now: NOW }, input),
      1,
    )

    const row = getDb()
      .prepare("SELECT status, source, snapshot FROM checkout_reservations WHERE public_id = ?")
      .get(publicId) as { status: string; source: string; snapshot: string }
    expect(row).toMatchObject({ status: "active", source: "web" })
    const snap = JSON.parse(row.snapshot)
    expect(snap.totals).toMatchObject({ subtotal: 4500, gross: 4500 })
    expect(snap.allocation).toHaveLength(2)
    expect(level(getDb(), s.ids.a)).toMatchObject({ on_hand: 5, reserved: 2 })
    expect(level(getDb(), s.ids.b)).toMatchObject({ reserved: 1 })
    expect(count(getDb(), "stock_movements WHERE kind = 'reservation' AND ref_id > 0")).toBe(2)
  })

  it("all or nothing: one line short at write time writes nothing", async () => {
    const s = await setup({ a: 5, b: 1 })
    const cart = s.cart()
    await s.add(cart, s.variants.a, 2)
    await s.add(cart, s.variants.b, 1)
    const input = await s.prepare(cart)
    // after the read, before the write, b's last unit goes to someone else
    getDb().prepare("UPDATE stock_levels SET reserved = 1 WHERE variant_id = ?").run(s.ids.b)
    await expect(createReservation(s.ctx, input)).rejects.toMatchObject({
      code: "INSUFFICIENT_STOCK",
    })
    expect(reservations()).toBe(0)
    expect(level(getDb(), s.ids.a)).toMatchObject({ reserved: 0 })
    expect(count(getDb(), "stock_movements WHERE kind = 'reservation'")).toBe(0)
  })

  it("stale cart version is rejected (CART_CHANGED), nothing written", async () => {
    const s = await setup({ a: 5, b: 5 })
    const cart = s.cart()
    const { lineKey } = await s.add(cart, s.variants.a, 1)
    const input = await s.prepare(cart)
    // another request changes the cart in between
    await updateLine(s.ctx, {
      cartPublicId: cart,
      variantPublicId: s.variants.a,
      lineKey,
      quantity: 3,
    })
    await expect(createReservation(s.ctx, input)).rejects.toMatchObject({ code: "CART_CHANGED" })
    expect(reservations()).toBe(0)
    expect(level(getDb(), s.ids.a)).toMatchObject({ reserved: 0 })
  })

  it("rejects a line below the variant minimum order quantity", async () => {
    const s = await setup({ a: 5, b: 5 }, { minOrderQtyA: 2 })
    const cart = s.cart()
    await s.add(cart, s.variants.a, 1)
    const input = await s.prepare(cart)
    await expect(createReservation(s.ctx, input)).rejects.toMatchObject({ code: "INVALID_INPUT" })
    expect(reservations()).toBe(0)
    expect(level(getDb(), s.ids.a)).toMatchObject({ reserved: 0 })
  })

  it("rejects a cart below the channel minimum order amount", async () => {
    const s = await setup({ a: 5, b: 5 }, { minOrderAmounts: { USD: 5000 } })
    const cart = s.cart()
    await s.add(cart, s.variants.a, 1)
    const input = await s.prepare(cart)
    await expect(createReservation(s.ctx, input)).rejects.toMatchObject({ code: "INVALID_INPUT" })
    expect(reservations()).toBe(0)
  })

  it("reserves a cart that meets both minimums", async () => {
    const s = await setup({ a: 5, b: 5 }, { minOrderQtyA: 2, minOrderAmounts: { USD: 4000 } })
    const cart = s.cart()
    await s.add(cart, s.variants.a, 2)
    await s.add(cart, s.variants.b, 1)
    const { publicId } = await s.reserve(cart)
    expect(publicId).toMatch(/^rsv_/)
    expect(reservations()).toBe(1)
    expect(level(getDb(), s.ids.a)).toMatchObject({ reserved: 2 })
  })

  it("raises the low-stock alert for every channel selling from the reserved warehouse", async () => {
    const s = await setup({ a: 5, b: 5 })
    const db = getDb()
    const run = (text: string, ...args: unknown[]) =>
      Number(db.prepare(text).run(...args).lastInsertRowid)
    const main = Number(db.prepare("SELECT id FROM channels").pluck().get())
    const other = run(
      `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at,
         updated_at) VALUES ('chn_other', 'other', 'USD', '["USD"]', '["en"]', ?, ?)`,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
       SELECT ?, id, 0, ?, ? FROM stock_locations WHERE public_id = ?`,
      other,
      NOW,
      NOW,
      s.location,
    )
    for (const [channelId, threshold] of [
      [main, 1],
      [other, 4],
    ]) {
      run(
        `INSERT INTO settings (scope, scope_id, key, value, created_at, updated_at)
         VALUES ('channel', ?, 'stock.lowStockThreshold', ?, ?, ?)`,
        channelId,
        String(threshold),
        NOW,
        NOW,
      )
    }
    const cart = s.cart()
    await s.add(cart, s.variants.a, 2)
    // sellable 5 → 3: crosses only the other channel's threshold
    await s.reserve(cart)
    const channels = db
      .prepare("SELECT json_extract(payload, '$.channel') FROM outbox WHERE event = 'stock.low'")
      .pluck()
      .all()
    expect(channels).toEqual([other])
  })

  it("release returns stock and coupon count; second release is a no-op", async () => {
    const s = await setup({ a: 5, b: 5 })
    const promo = s.coupon("SAVE10", 1)
    const cart = s.cart(["save10"])
    await s.add(cart, s.variants.a, 2)
    const { publicId } = await s.reserve(cart)
    expect(used(promo)).toBe(1)
    expect(level(getDb(), s.ids.a)).toMatchObject({ reserved: 2 })

    expect(await releaseReservation(s.ctx, { reservationPublicId: publicId })).toBe(true)
    expect(level(getDb(), s.ids.a)).toMatchObject({ on_hand: 5, reserved: 0 })
    expect(used(promo)).toBe(0)
    expect(count(getDb(), "promotion_usage")).toBe(0)
    const status = getDb()
      .prepare("SELECT status FROM checkout_reservations WHERE public_id = ?")
      .pluck()
      .get(publicId)
    expect(status).toBe("released")

    expect(await releaseReservation(s.ctx, { reservationPublicId: publicId })).toBe(false)
    expect(level(getDb(), s.ids.a)).toMatchObject({ reserved: 0 })
    expect(count(getDb(), "stock_movements WHERE kind = 'release'")).toBe(1)
    // the coupon is usable again
    await s.reserve(cart)
    expect(used(promo)).toBe(1)
  })

  it("exhausted coupon: COUPON_EXHAUSTED, no reservation or stock written", async () => {
    const s = await setup({ a: 5, b: 5 })
    const promo = s.coupon("LAST", 1)
    const [first, second] = [s.cart(["LAST"]), s.cart(["LAST"])]
    await s.add(first, s.variants.a, 1)
    await s.add(second, s.variants.a, 1)
    // both see the coupon when calculating (count 0), only the first consumes it
    const [a, b] = [await s.prepare(first), await s.prepare(second)]
    expect(b.totals.discount).toBe(100)
    await createReservation(s.ctx, a)
    await expect(createReservation(s.ctx, b)).rejects.toMatchObject({ code: "COUPON_EXHAUSTED" })
    expect(reservations()).toBe(1)
    expect(used(promo)).toBe(1)
    expect(level(getDb(), s.ids.a)).toMatchObject({ reserved: 1 })
  })

  it("coupon disabled or expired after pricing: COUPON_EXHAUSTED, nothing written", async () => {
    const s = await setup({ a: 5, b: 5 })
    const promo = s.coupon("GONE", 100)
    const cart = s.cart(["GONE"])
    await s.add(cart, s.variants.a, 1)
    const priced = await s.prepare(cart)
    expect(priced.totals.discount).toBe(100)
    const set = getDb().prepare("UPDATE promotions SET enabled = ?, ends_at = ? WHERE id = ?")
    for (const [enabled, endsAt] of [
      [0, null],
      [1, NOW],
    ]) {
      set.run(enabled, endsAt, promo)
      await expect(createReservation(s.ctx, priced)).rejects.toMatchObject({
        code: "COUPON_EXHAUSTED",
        status: 409,
      })
    }
    expect(reservations()).toBe(0)
    expect(used(promo)).toBe(0)
    expect(level(getDb(), s.ids.a)).toMatchObject({ reserved: 0 })
  })
})
