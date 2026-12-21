import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../../fulfillment/__testing__/seed"
import { refreshFulfillmentState } from "./refreshDerivedState"

// The seeded order has one physical line of 3 units; `digital` adds a digital line beside it.
function setup(db: Database.Database, lines: "physical" | "mixed" | "digital") {
  const s = seed(db)
  if (lines === "digital") {
    s.run("UPDATE order_lines SET fulfillment_type = 'digital' WHERE id = ?", s.line)
  }
  if (lines === "mixed") {
    s.run(
      `INSERT INTO order_lines (public_id, order_id, variant_id, name, sku, unit_price_net,
         unit_price_gross, base_unit_price, quantity, stock_units, fulfillment_type)
       VALUES ('itm_dig', ?, ?, 'E-book', 'SKU-D', 1000, 1200, 1000, 2, 0, 'digital')`,
      s.order,
      s.variant,
    )
  }
  let n = 0
  const ship = (quantity: number, state = "shipped") => {
    const fulfillment = s.run(
      `INSERT INTO fulfillments (public_id, order_id, location_id, kind, state, handler_code,
         created_at, updated_at) VALUES (?, ?, ?, 'physical', ?, 'manual', ?, ?)`,
      `ful_${++n}`,
      s.order,
      s.location,
      state,
      NOW,
      NOW,
    )
    s.run(
      "INSERT INTO fulfillment_lines (fulfillment_id, order_line_id, quantity) VALUES (?, ?, ?)",
      fulfillment,
      s.line,
      quantity,
    )
  }
  const status = async () => {
    await sqlitePlatform(db).atomic([refreshFulfillmentState(s.order, NOW)])
    return db.prepare("SELECT fulfillment_status FROM orders WHERE id = ?").pluck().get(s.order)
  }
  return { ship, status }
}

describeOnTargets("orders.fulfillment_status derivation", (getDb) => {
  it("marks a mixed order fulfilled, then delivered, once its physical lines ship", async () => {
    const t = setup(getDb(), "mixed")
    expect(await t.status()).toBe("unfulfilled")
    t.ship(3)
    expect(await t.status()).toBe("fulfilled")
    getDb().prepare("UPDATE fulfillments SET state = 'delivered'").run()
    expect(await t.status()).toBe("delivered")
  })

  it("keeps a partly shipped mixed order partially fulfilled", async () => {
    const t = setup(getDb(), "mixed")
    t.ship(2, "delivered")
    expect(await t.status()).toBe("partially_fulfilled")
  })

  it("leaves a digital-only order unfulfilled", async () => {
    const t = setup(getDb(), "digital")
    expect(await t.status()).toBe("unfulfilled")
  })

  it("derives a physical-only order as before", async () => {
    const t = setup(getDb(), "physical")
    t.ship(1)
    expect(await t.status()).toBe("partially_fulfilled")
    t.ship(2, "delivered")
    expect(await t.status()).toBe("fulfilled")
    getDb().prepare("UPDATE fulfillments SET state = 'delivered'").run()
    expect(await t.status()).toBe("delivered")
  })
})
