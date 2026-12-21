import { addLine, type CalcConfig, calculate, createReservation } from "@openmers/core"
import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW } from "../catalog/helpers"
import { count } from "../stock/helpers"
import { prepareCheckout, seedCheckout } from "./helpers"

describeOnTargets("checkout reservation shipping address", (getDb) => {
  // Reprices the prepared cart with one delivery or pickup method chosen and an optional address.
  const reserveWith = async (opts: {
    physical: boolean
    pickup: boolean
    address: Record<string, unknown> | null
  }) => {
    const s = await seedCheckout(getDb(), { a: 5, b: 5 })
    if (opts.physical)
      getDb().prepare("UPDATE product_variants SET fulfillment_type = 'physical'").run()
    const cart = s.cart()
    await addLine(
      { platform: s.p, now: NOW },
      { cartPublicId: cart, variantPublicId: s.variants.a, quantity: 1 },
    )
    const input = await prepareCheckout(s.p, s.ctx.channel, cart, s.paymentMethodId)
    const locationId = input.data.stock[0]?.locationId ?? null
    const data = {
      ...input.data,
      cart: { ...input.data.cart, shippingMethodId: 7, shippingAddress: opts.address },
    }
    const config: CalcConfig = {
      channel: s.ctx.channel,
      promotions: [],
      shippingMethods: [
        {
          id: 7,
          publicId: "shm_7",
          name: "Ship",
          zoneId: null,
          checkerCode: null,
          checkerArgs: null,
          calculatorCode: "flat",
          calculatorArgs: { amount: 0 },
          taxCategoryId: 1,
          pickupLocationId: opts.pickup ? locationId : null,
          channelIds: [s.ctx.channel.id],
        },
      ],
      tax: { zones: [], categories: [], rates: [] },
      now: NOW,
    }
    const totals = calculate(data, config)
    return createReservation({ platform: s.p, now: NOW }, { ...input, data, totals })
  }

  it("rejects a delivered order without a shipping address", async () => {
    await expect(
      reserveWith({ physical: true, pickup: false, address: null }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT", message: "shipping address required" })
    expect(count(getDb(), "checkout_reservations")).toBe(0)
  })

  it("rejects an address without a country", async () => {
    await expect(
      reserveWith({ physical: true, pickup: false, address: { city: "Berlin" } }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })

  it("reserves a delivered order with a shipping address", async () => {
    const { publicId } = await reserveWith({
      physical: true,
      pickup: false,
      address: { country: "DE", city: "Berlin" },
    })
    expect(publicId).toMatch(/^rsv_/)
  })

  it("reserves a pickup order without an address", async () => {
    const { publicId } = await reserveWith({ physical: true, pickup: true, address: null })
    expect(publicId).toMatch(/^rsv_/)
  })

  it("reserves a digital-only order without an address", async () => {
    const { publicId } = await reserveWith({ physical: false, pickup: false, address: null })
    expect(publicId).toMatch(/^rsv_/)
  })
})
