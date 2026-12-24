import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, HOST } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const address = { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" }

async function setup() {
  const h = await commerceHarness(closers)
  const a = await admin(h)
  const made = await a.call("admin/customers/create", { email: "buyer@example.com" })
  const customer = made.json.id as string
  const create = async (extra: Record<string, unknown> = {}) => {
    const r = await a.call("admin/draftOrders/create", {
      customer,
      lines: [
        { variant: h.variant, quantity: 2 },
        { name: "Engraving", physical: false, quantity: 1, unitPrice: 500 },
      ],
      discount: { kind: "percent", value: 1000, name: "Loyal customer" },
      shippingAddress: address,
      ...extra,
    })
    expect(r.status).toBe(200)
    return r.json.id as string
  }
  const get = async (id: string) => (await a.call("admin/draftOrders/get", { id })).json
  return { h, a, customer, create, get }
}

describe("admin draft orders", () => {
  it("prices catalog and free items with the shop's own discount and orders them by hand", async () => {
    const { h, a, create, get } = await setup()
    const id = await create()
    const draft = await get(id)
    expect(draft).toMatchObject({
      number: "D-1",
      status: "open",
      missing: null,
      lines: [
        { variant: h.variant, unitPrice: 1000, amount: 2000 },
        { variant: null, name: "Engraving", sku: null, unitPrice: 500 },
      ],
      totals: { subtotal: 2500, discount: 250, gross: 2250 },
    })
    // what a free item hangs on is no product of the shop
    const { items } = (await a.call("admin/products/list", {})).json
    expect(items.map((item: { slug: string }) => item.slug)).not.toContain("custom-item")
    // the shop's price was taken over when the draft was saved
    h.run("UPDATE prices SET amount = 9999")
    expect((await get(id)).totals.gross).toBe(2250)

    const done = await a.call("admin/draftOrders/complete", {
      id,
      version: draft.version,
      paymentMethod: "cod",
    })
    expect(done.status).toBe(200)
    expect(done.json.totals.gross).toBe(2250)
    expect(h.one<string>("SELECT group_concat(name) FROM order_lines")).toBe("Pen,Engraving")
    expect(
      h.sqlite.write.prepare("SELECT source, amount, description FROM order_adjustments").all(),
    ).toEqual([{ source: "manual", amount: 250, description: "Loyal customer" }])
    expect(await get(id)).toMatchObject({ status: "ordered", link: null })
    const again = { id, version: draft.version, paymentMethod: "cod" }
    expect((await a.call("admin/draftOrders/complete", again)).status).toBe(409)
    expect((await a.call("admin/draftOrders/delete", { id, version: 0 })).status).toBe(409)
  })

  it("charges no tax to a member of a tax exempt group", async () => {
    const { h, a, customer, create, get } = await setup()
    h.run("DELETE FROM tax_rates")
    h.run(
      `INSERT INTO zones (public_id, name, created_at, updated_at) VALUES ('zon_us', 'US', 0, 0)`,
    )
    h.run(
      `INSERT INTO zone_members (zone_id, country)
       SELECT id, 'US' FROM zones WHERE public_id = 'zon_us'`,
    )
    h.run(
      `INSERT INTO tax_rates (public_id, zone_id, tax_category_id, rate_bp, created_at, updated_at)
       SELECT 'txr_all_' || z.id || '_' || c.id, z.id, c.id, 1000, 0, 0 FROM zones z, tax_categories c`,
    )
    h.commerce.invalidate?.()
    expect((await get(await create())).totals.tax).toBeGreaterThan(0)
    const groups = "admin/customers/groups"
    const plain = { name: "Marketing", affectsCommerce: false, taxExempt: true }
    expect((await a.call(`${groups}/create`, plain)).status).toBe(400)
    const made = await a.call(`${groups}/create`, { name: "Schools", affectsCommerce: true })
    const { id } = made.json
    expect((await a.call(`${groups}/members/add`, { id, customerId: customer })).status).toBe(200)
    expect((await get(await create())).totals.tax).toBeGreaterThan(0)
    expect((await a.call(`${groups}/rename`, { id, taxExempt: true })).json.changed).toBe(true)
    expect((await a.call(`${groups}/list`, {})).json.items[0].taxExempt).toBe(true)
    expect((await get(await create())).totals.tax).toBe(0)
  })

  it("lets the holder of the link pay the draft but not change it", async () => {
    const { h, customer, create, get } = await setup()
    const id = await create()
    const { link } = await get(id)
    const shopper = h.client()
    const opened = await h.app.request(`http://${HOST}${new URL(link).pathname}`)
    expect(opened.status).toBe(303)
    expect(opened.headers.get("location")).toBe("/checkout")
    const [cookie = ""] = (opened.headers.getSetCookie()[0] ?? "").split(";")
    shopper.jar.set("om_c", cookie.slice("om_c=".length))

    const seen = await shopper.call("shop/cart/get")
    expect(seen.json.cart).toMatchObject({ prepared: true, totals: { gross: 2250 } })
    const change = await shopper.call("shop/cart/updateLine", {
      variant: h.variant,
      lineKey: "",
      quantity: 1,
    })
    expect(change.status).toBe(400)
    const coupon = await shopper.call("shop/cart/applyCoupon", { code: "SAVE" })
    expect(coupon.status).toBe(400)

    const paid = await shopper.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", version: seen.json.cart.version, total: 2250 },
      { "idempotency-key": "draft-pay-0001" },
    )
    expect(paid.status).toBe(200)
    expect(
      h.one<string>("SELECT c.public_id FROM orders o JOIN customers c ON c.id = o.customer_id"),
    ).toBe(customer)
    expect(await get(id)).toMatchObject({ status: "ordered" })
    const late = await h.app.request(`http://${HOST}${new URL(link).pathname}`)
    expect(late.headers.get("location")).toBe("/cart")
  })

  it("starts a cart of the shopper's own when they shop on, and refuses a forged link", async () => {
    const { h, create, get } = await setup()
    const { link } = await get(await create())
    const opened = await h.app.request(`http://${HOST}${new URL(link).pathname}`)
    const [cookie = ""] = (opened.headers.getSetCookie()[0] ?? "").split(";")
    const shopper = h.client({ om_c: cookie.slice("om_c=".length) })
    const added = await shopper.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    expect(added.json.cart).toMatchObject({ prepared: false, lines: [{ quantity: 1 }] })
    const forged = await h.app.request(`http://${HOST}/api/pay/cart_x.AAAA`)
    expect(forged.headers.get("location")).toBe("/cart")
    expect(forged.headers.getSetCookie()).toEqual([])
  })

  it("replaces the lines on update, sends the link and deletes", async () => {
    const { h, a, customer, create, get } = await setup()
    const id = await create()
    const body = {
      id,
      version: 0,
      customer,
      lines: [{ name: "Gift basket", quantity: 3, unitPrice: 700 }],
      note: "Call first",
    }
    expect((await a.call("admin/draftOrders/update", body)).status).toBe(200)
    expect((await a.call("admin/draftOrders/update", body)).status).toBe(409)
    expect(await get(id)).toMatchObject({
      note: "Call first",
      units: 3,
      missing: "address",
      totals: { gross: 2100 },
    })
    const sent = await a.call("admin/draftOrders/send", { id, message: "As we agreed" })
    expect(sent.status).toBe(200)
    expect((await a.call("admin/draftOrders/list")).json.items).toMatchObject([
      { id, status: "sent", customer: { id: customer } },
    ])
    expect(h.one<number>("SELECT count(*) FROM outbox WHERE payload LIKE '%draft_order%'")).toBe(1)
    const { version } = await get(id)
    expect((await a.call("admin/draftOrders/delete", { id, version })).status).toBe(200)
    expect(h.one<number>("SELECT count(*) FROM carts")).toBe(0)
  })
})
