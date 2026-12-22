import {
  addLine,
  type CreateReservationInput,
  createReservation,
  type StockLine,
} from "@openmers/core"
import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW } from "../catalog/helpers"
import { count } from "../stock/helpers"
import { prepareCheckout, seedCheckout } from "./helpers"

describeOnTargets("checkout: what is not reserved", (getDb) => {
  const prepared = async (sql?: string) => {
    const s = await seedCheckout(getDb(), { a: 5, b: 5 })
    if (sql) getDb().prepare(sql).run()
    const cart = s.cart()
    await addLine(
      { platform: s.p, now: NOW },
      { cartPublicId: cart, variantPublicId: s.variants.a, quantity: 1 },
    )
    const input = await prepareCheckout(s.p, s.ctx.channel, cart, s.paymentMethodId)
    return {
      input,
      reserve: (i: CreateReservationInput) => createReservation({ platform: s.p, now: NOW }, i),
    }
  }

  it.each<[string, string, (i: CreateReservationInput) => CreateReservationInput]>([
    [
      "a cart that was already ordered",
      "cart is not active",
      (i) => ({ ...i, data: { ...i.data, cart: { ...i.data.cart, status: "completed" } } }),
    ],
    ["an empty cart", "cart is empty", (i) => ({ ...i, data: { ...i.data, lines: [] } })],
    [
      "a line that can no longer be sold",
      "cart has unavailable lines",
      (i) => ({
        ...i,
        totals: { ...i.totals, unavailable: [{ lineId: 1, reason: "NOT_SELLABLE" }] },
      }),
    ],
    [
      "goods to ship without a shipping method",
      "shipping method not selected",
      (i) => ({
        ...i,
        totals: {
          ...i.totals,
          shipping: { ...i.totals.shipping, needsShipping: true, methodId: null },
        },
      }),
    ],
    [
      "a company order without a signed-in customer",
      "order has no customer for the company",
      (i) => ({ ...i, companyId: 1 }),
    ],
  ])("refuses %s", async (_name, message, change) => {
    const { input, reserve } = await prepared()
    await expect(reserve(change(input))).rejects.toMatchObject({ message })
    expect(count(getDb(), "checkout_reservations")).toBe(0)
  })

  it("holds no stock for a variant whose stock is not tracked", async () => {
    const { input, reserve } = await prepared("UPDATE product_variants SET track_inventory = 0")
    await reserve(input)
    const row = getDb().prepare("SELECT snapshot FROM checkout_reservations").pluck().get()
    const snapshot = JSON.parse(String(row)) as { allocation: StockLine[] }
    expect(snapshot.allocation).toEqual([])
    expect(count(getDb(), "stock_levels WHERE reserved > 0")).toBe(0)
  })
})
