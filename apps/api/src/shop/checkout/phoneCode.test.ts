import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, NOW } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const MINUTE = 60_000

/** A cart ready to be paid at the door; `place` tries to order it with an optional code. */
async function setup(options: { sms?: boolean; phone?: string } = {}) {
  const h = await commerceHarness(closers, { notify: { sms: options.sms ?? true } })
  h.run(`UPDATE payment_methods SET handler_args = '{"phoneCode":"sms"}' WHERE code = 'cod'`)
  const c = h.client()
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const setPhone = (phone: string | undefined) =>
    h.run(
      "UPDATE carts SET shipping_address = ?",
      JSON.stringify({
        addressLine1: "Road 1",
        city: "Izmir",
        country: "TR",
        ...(phone ? { phone } : {}),
      }),
    )
  setPhone("phone" in options ? options.phone : "+905551112233")
  let n = 0
  const place = async (phoneCode?: string) => {
    n += 1
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", email: "guest@example.com", ...(phoneCode ? { phoneCode } : {}) },
      { "idempotency-key": `phone-key-${n}` },
    )
    return r.status === 200 ? "placed" : r.json.message
  }
  const codes = () =>
    (
      h.sqlite.write
        .prepare("SELECT payload FROM outbox WHERE event = 'notify.send' ORDER BY id")
        .pluck()
        .all() as string[]
    )
      .map((payload) => JSON.parse(payload))
      .filter((payload) => payload.type === "phone_code")
  return { h, place, codes, setPhone }
}

describe("cash on delivery with a phone code", () => {
  it("places the order only with the code from the message", async () => {
    const t = await setup()
    expect(await t.place()).toBe("phone code sent")
    expect(await t.place()).toBe("phone code sent")
    expect(t.codes()).toHaveLength(1)
    const [message] = t.codes()
    expect(message).toMatchObject({ channel: "sms", recipient: "+905551112233" })
    expect(message.data.code).toMatch(/^\d{6}$/)
    const wrong = message.data.code === "000000" ? "000001" : "000000"
    expect(await t.place(wrong)).toBe("phone code wrong")
    expect(t.h.one("SELECT count(*) FROM orders")).toBe(0)
    expect(await t.place(message.data.code)).toBe("placed")
  })

  it("stops guessing after five tries, even with the right code", async () => {
    const t = await setup()
    await t.place()
    const { code } = t.codes()[0].data
    const wrong = code === "000000" ? "000001" : "000000"
    for (let i = 0; i < 5; i += 1) expect(await t.place(wrong)).toBe("phone code wrong")
    expect(await t.place(code)).toBe("phone code limit reached")
  })

  it("does not take a code for another number, or an old one", async () => {
    const t = await setup()
    await t.place()
    const first = t.codes()[0].data.code
    t.setPhone("+905554445566")
    expect(await t.place(first)).toBe("phone code sent")
    expect(t.codes()[1].recipient).toBe("+905554445566")
    t.h.clock.now = NOW + 31 * MINUTE
    expect(await t.place(t.codes()[1].data.code)).toBe("phone code sent")
    expect(await t.place(t.codes()[2].data.code)).toBe("placed")
  })

  it("sends at most five messages for one cart", async () => {
    const t = await setup()
    for (let i = 0; i < 5; i += 1) {
      t.h.clock.now = NOW + i * 2 * MINUTE
      expect(await t.place()).toBe("phone code sent")
    }
    t.h.clock.now = NOW + 20 * MINUTE
    t.setPhone("+905554445566")
    expect(await t.place()).toBe("phone code limit reached")
    expect(t.codes()).toHaveLength(5)
  })

  it("needs a phone number, and is skipped while SMS is not set up", async () => {
    expect(await (await setup({ phone: undefined })).place()).toMatch(/missing: phone/)
    expect(await (await setup({ sms: false })).place()).toBe("placed")
  })
})
