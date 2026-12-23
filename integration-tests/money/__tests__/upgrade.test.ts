import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { gunzipSync } from "node:zlib"
import { afterAll, describe, expect, it } from "vitest"
import { createOutside } from "../support/outside"
import { type RunningShop, startNode, startWorker } from "../support/servers"
import { reopenShop } from "../support/shop"

// The database a shop on v0.1.0 made through its own API: one product with three pieces and one paid
// order of 45.00 EUR. Every later version has to open it. Add a file here for each release.
const SHOP = join(import.meta.dirname, "../fixtures/v0.1.0.sqlite.gz")
const SETTINGS = {
  OPENMERS_AUTH_SECRET: "upgrade-test-auth-secret-0123456789",
  OPENMERS_KEK: "upgrade-test-kek-0123456789abcdef01",
  OPENMERS_RESEND_API_KEY: "re_test",
  OPENMERS_EMAIL_FROM: "shop@example.com",
}
const RESERVATION = "rsv_BHZ3EWA7MD"

const dir = mkdtempSync(join(tmpdir(), "openmers-upgrade-"))
const database = join(dir, "shop.sqlite")
writeFileSync(database, gunzipSync(readFileSync(SHOP)))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const outside = createOutside()
const page = outside.remember(RESERVATION, 4500)

// Node brings the database up to date at start; the Worker then opens what Node left behind.
describe.each([
  { target: "Node + SQLite", start: startNode, refunded: 0, stock: 3, orders: 1 },
  { target: "Workers + D1", start: startWorker, refunded: 1500, stock: 3, orders: 2 },
])("a v0.1.0 shop on $target", ({ start, refunded, stock, orders }) => {
  let running: RunningShop | undefined
  afterAll(() => running?.stop())

  it("keeps its orders, refunds an old payment and sells again", async () => {
    running = await start(outside, SETTINGS, database)
    const shop = await reopenShop(running, outside)

    const { items } = await shop.admin.must("admin/orders/list", {})
    expect(items).toHaveLength(orders)
    const old = await shop.order(items.at(-1).id)
    const [payment] = old.payments
    expect(old).toMatchObject({ totalGross: 4500, lines: [{ sku: "SHIRT-1", quantity: 1 }] })
    expect(payment).toMatchObject({ state: "settled", amount: 4500, refunded })

    // the card service key saved by the old version still opens
    const refund = { id: payment.id, amount: 1500, idempotencyKey: `refund-after-${refunded}` }
    expect((await shop.admin.must("admin/payments/refund", refund)).state).toBe("settled")
    expect(page.state).toMatchObject({ refunded: refunded + 1500 })

    const { items: products } = await shop.admin.must("admin/products/list", {})
    const shirt = products.find((p: { name: string }) => p.name === "Shirt 1")
    const { variants } = await shop.admin.must("admin/products/get", { publicId: shirt.publicId })
    const variant = variants[0].publicId
    expect(await shop.stockOf(variant)).toMatchObject({ onHand: stock, reserved: orders })

    const buyer = await shop.buyer(variant, "new@example.com")
    const { json } = await buyer.reserve()
    outside.payment(json.reservation).state.status = "paid"
    expect(await shop.notify(json.reservation)).toBe(200)
    expect((await buyer.back(json.reservation)).status).toBe("placed")
    expect(await shop.stockOf(variant)).toMatchObject({ reserved: orders + 1 })
  })
})
