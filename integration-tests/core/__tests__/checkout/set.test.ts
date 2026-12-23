import {
  addLine,
  addVariant,
  approveReturn,
  auditReserved,
  buildIndex,
  cancelFulfillment,
  cancelOrder,
  createFulfillment,
  getOrder,
  receiveReturn,
  removeVariant,
  requestReturn,
  setPrices,
  setStock,
  setVariantComponents,
} from "@openmers/core"
import {
  describeOnTargets,
  describeRaceOnTargets,
  expectExactlyOneWinner,
} from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../../../packages/core/src/features/__testing__/sqlitePlatform"
import { loadProductSource } from "../../../../packages/core/src/features/catalogIndex/load/loadProductSource"
import { NOW } from "../catalog/helpers"
import { count, level } from "../stock/helpers"
import { reserveCart } from "./helpers"
import { seedSettle } from "./settleHelpers"

/** Two stocked variants (a, b) and a third, `set`, that is sold as 2 × a + 1 × b. */
async function seedSet(conn: Database.Database, stock: { a: number; b: number }) {
  const s = await seedSettle(conn, stock)
  const set = await addVariant(s.ctx, {
    productPublicId: s.product,
    variant: { sku: "SET-1", taxCategoryCode: "standard" },
  })
  const list = conn.prepare("SELECT public_id FROM price_lists").pluck().get() as string
  await setPrices(s.ctx, {
    priceListPublicId: list,
    items: [{ variantPublicId: set.publicId, amount: 3000 }],
  })
  conn.prepare("UPDATE product_variants SET fulfillment_type = 'physical'").run()
  const compose = (
    components: { variantId: string; quantity: number }[],
    variantId = set.publicId,
  ) => setVariantComponents(s.ctx, { variantId, components })
  await compose([
    { variantId: s.variants.a, quantity: 2 },
    { variantId: s.variants.b, quantity: 1 },
  ])
  // shipping methods are out of scope: digital lines need none
  conn.prepare("UPDATE product_variants SET fulfillment_type = 'digital'").run()
  const cartOf = async (variantPublicId: string, quantity: number) => {
    const cart = s.cart()
    conn.prepare("UPDATE carts SET customer_id = ? WHERE public_id = ?").run(s.customerId, cart)
    await addLine({ platform: s.p, now: NOW }, { cartPublicId: cart, variantPublicId, quantity })
    return cart
  }
  return { ...s, set: set.publicId, compose, cartOf }
}

describeOnTargets("a set of different products", (getDb) => {
  const db = () => getDb()
  const ordered = async (stock = { a: 10, b: 5 }) => {
    const s = await seedSet(db(), stock)
    const cart = await s.cartOf(s.set, 2)
    const { publicId } = await reserveCart(s.p, s.ctx.channel, cart, s.paymentMethodId)
    const snapshot = JSON.parse(
      db()
        .prepare("SELECT snapshot FROM checkout_reservations WHERE public_id = ?")
        .pluck()
        .get(publicId) as string,
    )
    const held = {
      a: level(db(), s.ids.a).reserved,
      b: level(db(), s.ids.b).reserved,
    }
    const { orderPublicId } = await s.settle(s.paid(publicId, Number(snapshot.totals.gross)))
    db().prepare("UPDATE order_lines SET fulfillment_type = 'physical'").run()
    const admin = {
      platform: s.p,
      now: NOW,
      actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
      requestId: "req-1",
      channelId: s.ctx.channel.id,
    }
    const line = db().prepare("SELECT id, public_id FROM order_lines").get() as {
      id: number
      public_id: string
    }
    return { s, held, orderPublicId, admin, line }
  }
  const stock = (s: { ids: { a: number; b: number } }) => {
    const pick = ({ on_hand, reserved }: { on_hand: number; reserved: number }) => [
      on_hand,
      reserved,
    ]
    return { a: pick(level(db(), s.ids.a)), b: pick(level(db(), s.ids.b)) }
  }

  it("reserves its components, keeps its contents on the order and gives them back on cancel", async () => {
    const { s, held, orderPublicId, admin } = await ordered()
    expect(held).toEqual({ a: 4, b: 2 })
    expect(stock(s)).toEqual({ a: [10, 4], b: [5, 2] })

    // what the set contains later does not touch the sold one
    db().prepare("UPDATE product_variants SET fulfillment_type = 'physical'").run()
    await s.compose([{ variantId: s.variants.b, quantity: 9 }])
    const view = await getOrder(s.p, { orderPublicId, channelId: s.ctx.channel.id })
    expect(view?.lines[0]?.contents).toEqual([
      { sku: "K-1", name: "Kalem", quantity: 2 },
      { sku: "K-2", name: "Kalem", quantity: 1 },
    ])
    const drifts = (await auditReserved(s.p)).drifts.filter((d) => d.kind === "reserved")
    expect(drifts).toEqual([])

    await cancelOrder(admin, { orderPublicId, methodOf: () => undefined })
    expect(stock(s)).toEqual({ a: [10, 0], b: [5, 0] })
  })

  it("ships in parts, undoes a shipment and restocks a return, component by component", async () => {
    const { s, orderPublicId, admin, line } = await ordered()
    const ship = (quantity: number) =>
      createFulfillment(admin, { orderPublicId, lines: [{ id: line.id, quantity }] })
    const first = await ship(1)
    expect(stock(s)).toEqual({ a: [8, 2], b: [4, 1] })
    await cancelFulfillment(admin, { fulfillmentPublicId: first.publicId })
    expect(stock(s)).toEqual({ a: [10, 4], b: [5, 2] })

    const all = await ship(2)
    expect(stock(s)).toEqual({ a: [6, 0], b: [3, 0] })
    db()
      .prepare("UPDATE fulfillments SET state = 'delivered', delivered_at = ? WHERE public_id = ?")
      .run(NOW, all.publicId)
    expect((await auditReserved(s.p)).drifts).toEqual([])
    const ret = await requestReturn(admin, {
      orderPublicId,
      lines: [{ orderLinePublicId: line.public_id, quantity: 1, restockable: true }],
      kind: "other",
    })
    await approveReturn(admin, { returnPublicId: ret.publicId })
    await receiveReturn(admin, { returnPublicId: ret.publicId })
    expect(stock(s)).toEqual({ a: [8, 0], b: [4, 0] })
  })

  it("refuses the order when one component is short and holds nothing", async () => {
    const s = await seedSet(db(), { a: 10, b: 1 })
    const cart = await s.cartOf(s.set, 2)
    await expect(reserveCart(s.p, s.ctx.channel, cart, s.paymentMethodId)).rejects.toMatchObject({
      code: "INSUFFICIENT_STOCK",
    })
    expect(level(db(), s.ids.a).reserved).toBe(0)
  })

  it("shows as many as the scarcest component allows and rebuilds when that changes", async () => {
    const s = await seedSet(db(), { a: 10, b: 3 })
    const shown = async () => {
      const loaded = await loadProductSource(s.p.db, s.product, NOW)
      if (!loaded?.source) throw new Error("no source")
      const id = db().prepare("SELECT id FROM product_variants WHERE sku = 'SET-1'").pluck().get()
      const view = buildIndex(loaded.source).views[0]?.data as {
        variants: { sku: string; stock: string; contents: unknown[] }[]
      }
      return {
        available: loaded.source.available[s.ctx.channel.id]?.[id as number],
        view: view.variants.find((v) => v.sku === "SET-1"),
      }
    }
    expect(await shown()).toMatchObject({
      available: 3,
      view: {
        contents: [
          { name: "Kalem", quantity: 2 },
          { name: "Kalem", quantity: 1 },
        ],
      },
    })
    db().prepare("DELETE FROM outbox").run()
    await setStock(s.ctx, {
      variantPublicId: s.variants.a,
      locationPublicId: s.location,
      onHand: 1,
    })
    expect(count(db(), "outbox WHERE kind = 'reindex'")).toBeGreaterThan(0)
    expect(await shown()).toMatchObject({ available: 0, view: { stock: "out" } })

    const version = db()
      .prepare("SELECT version FROM product_variants WHERE id = ?")
      .pluck()
      .get(s.ids.b) as number
    const cart = await s.cartOf(s.set, 1)
    await removeVariant(s.ctx, {
      publicId: s.variants.b,
      productPublicId: s.product,
      version,
    })
    await expect(reserveCart(s.p, s.ctx.channel, cart, s.paymentMethodId)).rejects.toMatchObject({
      message: "cart has unavailable lines",
    })
  })

  it("refuses a set in a set, itself, a digital part and a variant with stock of its own", async () => {
    const s = await seedSet(db(), { a: 1, b: 0 })
    const one = (variantId: string) => [{ variantId, quantity: 1 }]
    await expect(s.compose(one(s.variants.b))).rejects.toThrow("digital")
    db().prepare("UPDATE product_variants SET fulfillment_type = 'physical'").run()
    await expect(s.compose(one(s.set))).rejects.toThrow("itself")
    await expect(s.compose(one(s.set), s.variants.b)).rejects.toThrow("SET-1 is a set itself")
    await expect(s.compose([...one(s.variants.a), ...one(s.variants.a)])).rejects.toThrow("twice")
    await expect(
      setStock(s.ctx, { variantPublicId: s.set, locationPublicId: s.location, onHand: 3 }),
    ).rejects.toThrow("a set has no stock of its own")
    await s.compose([])
    await expect(s.compose(one(s.variants.b), s.variants.a)).rejects.toThrow("stock of its own")
    await setStock(s.ctx, { variantPublicId: s.set, locationPublicId: s.location, onHand: 3 })
    expect(count(db(), "variant_components")).toBe(0)
  })
})

describeRaceOnTargets("a set and a single product race for the last piece", (open) => {
  it("lets exactly one of them have it", async () => {
    const file = await open()
    try {
      const s = await seedSet(file.connect(), { a: 2, b: 5 })
      const [set, single] = [await s.cartOf(s.set, 1), await s.cartOf(s.variants.a, 1)]
      const [x, y] = [sqlitePlatform(file.connect()), sqlitePlatform(file.connect())]
      const results = await Promise.allSettled([
        reserveCart(x, s.ctx.channel, set, s.paymentMethodId),
        reserveCart(y, s.ctx.channel, single, s.paymentMethodId),
      ])
      expectExactlyOneWinner(results, "INSUFFICIENT_STOCK")
      const check = file.connect()
      const setWon = results[0]?.status === "fulfilled"
      expect(level(check, s.ids.a).reserved).toBe(setWon ? 2 : 1)
      expect(level(check, s.ids.b).reserved).toBe(setWon ? 1 : 0)
    } finally {
      file.close()
    }
  })
})
