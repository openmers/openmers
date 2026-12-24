import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { DAY, placeOrder, seed } from "../__testing__/fixtures"
import { type Breakdown, reportBreakdown } from "./breakdown"

describeOnTargets("sales breakdown", (getDb) => {
  async function setup() {
    const db = getDb()
    const s = seed(db)
    await placeOrder(s, "USD", 3, 1000, 1200)
    await placeOrder(s, "EUR", 1, 900, 1000)
    const run = (text: string, ...args: unknown[]) => db.prepare(text).run(...args)
    run(`UPDATE products SET vendor = ' Acme ', product_type = NULL`)
    run(
      `INSERT INTO product_translations (product_id, lang, name, slug, created_at, updated_at)
      VALUES (?, 'tr', 'Kupa', 'kupa', 0, 0), (?, 'en', 'Mug', 'mug', 0, 0)`,
      s.product,
      s.product,
    )
    for (const id of [1, 2]) {
      run(
        `INSERT INTO collections (id, public_id, position, created_at, updated_at)
        VALUES (?, ?, 0, 0, 0)`,
        id,
        `col_${id}`,
      )
      run(
        `INSERT INTO collection_translations (collection_id, lang, name, slug, created_at, updated_at)
        VALUES (?, 'en', ?, ?, 0, 0)`,
        id,
        `Set ${id}`,
        `set-${id}`,
      )
      run(
        "INSERT INTO collection_variants (collection_id, variant_id) VALUES (?, ?)",
        id,
        s.variant,
      )
    }
    const usd = Number(db.prepare("SELECT id FROM orders WHERE currency = 'USD'").pluck().get())
    run(`UPDATE orders SET shipping_address = '{"country":"TR"}' WHERE id = ?`, usd)
    run(
      `INSERT INTO order_adjustments (order_id, source, amount, target, description)
      VALUES (?, 'coupon', 300, 'order', 'SPRING'), (?, 'coupon', 200, 'shipping', 'SPRING'),
        (?, 'manual', 500, 'order', 'Store credit')`,
      usd,
      usd,
      usd,
    )
    const by = async (group: Breakdown) => {
      const report = await reportBreakdown(sqlitePlatform(db), s.channel, {
        from: DAY,
        to: DAY,
        by: group,
      })
      return report.currencies.flatMap(({ currency, items }) =>
        items.map((item) => [
          currency,
          item.name,
          item.orders,
          item.quantity,
          item.sales,
          item.discount,
        ]),
      )
    }
    return { by }
  }

  it("groups by what the products are, in the shop's language", async () => {
    const { by } = await setup()
    expect(await by("product")).toEqual([
      ["EUR", "Mug", 1, 1, 900, null],
      ["USD", "Mug", 1, 3, 3000, null],
    ])
    expect((await by("vendor")).map((row) => row[1])).toEqual(["Acme", "Acme"])
    expect((await by("product_type")).map((row) => row[1])).toEqual(["", ""])
    expect((await by("collection")).map((row) => row.slice(0, 2))).toEqual([
      ["EUR", "Set 1"],
      ["EUR", "Set 2"],
      ["USD", "Set 1"],
      ["USD", "Set 2"],
    ])
  })

  it("counts an order once per country and discount, and store credit is no discount", async () => {
    const { by } = await setup()
    expect(await by("country")).toEqual([
      ["EUR", "", 1, 1, 900, null],
      ["USD", "TR", 1, 3, 3000, null],
    ])
    expect(await by("discount")).toEqual([["USD", "SPRING", 1, 3, 3000, 500]])
  })
})
