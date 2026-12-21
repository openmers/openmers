import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createReservation } from "../../checkout/reserve/createReservation"
import { calculate } from "../calculate/calculate"
import type { CalcConfig } from "../calculate/types"
import { addLine } from "../lines/addLine"
import { loadCartData } from "./loadCartData"

const NOW = 1_700_000_000_000
const config: CalcConfig = {
  channel: { id: 1, defaultTaxZoneId: null, pricesIncludeTax: false },
  promotions: [],
  shippingMethods: [],
  tax: { zones: [], categories: [], rates: [] },
  now: NOW,
}

let db: Database.Database
const run = (sql: string, ...args: unknown[]) =>
  Number(db.prepare(sql).run(...args).lastInsertRowid)

/** Two channels; `var_1` (digital, priced) is listed only in channel 1; `cart_1` is in channel 1. */
function seed() {
  for (const code of ["web", "b2b"]) {
    run(
      `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
       VALUES (?, ?, 'USD', '["USD"]', '["en"]', ?, ?)`,
      `chn_${code}`,
      code,
      NOW,
      NOW,
    )
  }
  run(
    "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('std', 'std', ?, ?)",
    NOW,
    NOW,
  )
  run("INSERT INTO products (public_id, created_at, updated_at) VALUES ('prod_1', ?, ?)", NOW, NOW)
  run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, fulfillment_type,
       created_at, updated_at) VALUES ('var_1', 1, 'PEN-1', 1, 'digital', ?, ?)`,
    NOW,
    NOW,
  )
  run("INSERT INTO product_channels (product_id, channel_id, created_at) VALUES (1, 1, ?)", NOW)
  run("INSERT INTO variant_channels (variant_id, channel_id, created_at) VALUES (1, 1, ?)", NOW)
  run(
    `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority, includes_tax,
       created_at, updated_at) VALUES ('pl_1', 'base', 1, 'USD', 'base', 0, 0, ?, ?)`,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO prices (price_list_id, variant_id, amount, currency, created_at, updated_at)
     VALUES (1, 1, 5000, 'USD', ?, ?)`,
    NOW,
    NOW,
  )
  for (const [publicId, channel] of [
    ["cart_1", 1],
    ["cart_2", 2],
  ] as const) {
    run(
      `INSERT INTO carts (public_id, channel_id, currency, coupon_codes, expires_at, created_at,
         updated_at) VALUES (?, ?, 'USD', '[]', ?, ?, ?)`,
      publicId,
      channel,
      NOW + 1000,
      NOW,
      NOW,
    )
  }
}

async function totalsOf() {
  const data = await loadCartData(sqlitePlatform(db), { cartPublicId: "cart_1", lang: "en" })
  return { data: data!, totals: calculate(data!, config) }
}

beforeEach(() => {
  db = openTestDb()
  seed()
})
afterEach(() => db.close())

describe("cart line sellability", () => {
  it("an archived product in the cart blocks the reservation", async () => {
    const ctx = { platform: sqlitePlatform(db), now: NOW }
    await addLine(ctx, { cartPublicId: "cart_1", variantPublicId: "var_1", quantity: 1 })
    expect((await totalsOf()).totals.unavailable).toEqual([])

    run("UPDATE products SET status = 'archived'")
    const { data, totals } = await totalsOf()
    expect(totals.unavailable).toEqual([{ lineId: data.lines[0]!.id, reason: "NOT_SELLABLE" }])
    await expect(
      createReservation(ctx, { data, totals, paymentMethodId: 1, expiresAt: NOW + 60_000 }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    expect(db.prepare("SELECT count(*) FROM checkout_reservations").pluck().get()).toBe(0)
  })

  it("a line whose variant left the cart's channel is not sellable", async () => {
    const ctx = { platform: sqlitePlatform(db), now: NOW }
    await addLine(ctx, { cartPublicId: "cart_1", variantPublicId: "var_1", quantity: 1 })
    run("DELETE FROM variant_channels")
    expect((await totalsOf()).totals.unavailable[0]?.reason).toBe("NOT_SELLABLE")
  })

  it("rejects adding a variant that is not listed in the cart's channel", async () => {
    const ctx = { platform: sqlitePlatform(db), now: NOW }
    await expect(
      addLine(ctx, { cartPublicId: "cart_2", variantPublicId: "var_1", quantity: 1 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
    expect(db.prepare("SELECT count(*) FROM cart_lines").pluck().get()).toBe(0)
  })
})
