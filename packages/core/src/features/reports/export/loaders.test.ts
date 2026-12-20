import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { loaderFor } from "./loaders"
import { collectCsv } from "./readers"

const NOW = Date.UTC(2026, 0, 10, 12)
const DAY_START = Date.UTC(2026, 0, 10)
const DAY_END = Date.UTC(2026, 0, 11)

function run(db: import("better-sqlite3").Database, text: string, ...args: unknown[]): number {
  return Number(db.prepare(text).run(...args).lastInsertRowid)
}

function channel(db: import("better-sqlite3").Database, code: string): number {
  return run(
    db,
    `INSERT INTO channels (public_id, code, default_currency, currencies, default_lang, langs,
       timezone, created_at, updated_at) VALUES (?, ?, 'USD', '["USD"]', 'en', '["en"]', 'UTC', ?, ?)`,
    `chn_${code}`,
    code,
    NOW,
    NOW,
  )
}

function customer(db: import("better-sqlite3").Database, publicId: string, email: string): number {
  const id = run(
    db,
    `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
     VALUES (?, ?, ?, 'checkout', ?, ?)`,
    publicId,
    email,
    email,
    NOW,
    NOW,
  )
  return id
}

function order(
  db: import("better-sqlite3").Database,
  number: string,
  channelId: number,
  customerId: number,
  total: number,
): void {
  const method = run(
    db,
    `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
     VALUES (?, 'Fake', 0, 'fake', ?, ?)`,
    `fake_${number}`,
    NOW,
    NOW,
  )
  const reservation = run(
    db,
    `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
       payment_method_id, status, expires_at, created_at, updated_at)
     VALUES (?, 0, ?, '{}', ?, 'settled', ?, ?, ?)`,
    `rsv_${number}`,
    channelId,
    method,
    NOW,
    NOW,
    NOW,
  )
  run(
    db,
    `INSERT INTO orders (public_id, number, channel_id, customer_id, reservation_id, currency,
       subtotal_net, tax_total, total_gross, discount_total, shipping_total, state, payment_status,
       lang, placed_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'USD', ?, 0, ?, 0, 0, 'placed', 'paid', 'en', ?, ?)`,
    `ord_${number}`,
    number,
    channelId,
    customerId,
    reservation,
    total,
    total,
    NOW,
    NOW,
  )
}

function lowStock(
  db: import("better-sqlite3").Database,
  channelId: number,
  sku: string,
  available: number,
): void {
  const existingTax = db.prepare("SELECT id FROM tax_categories").pluck().get() as
    | number
    | undefined
  const tax =
    existingTax ??
    run(
      db,
      "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('vat', 'VAT', ?, ?)",
      NOW,
      NOW,
    )
  const product = run(
    db,
    "INSERT INTO products (public_id, status, created_at, updated_at) VALUES (?, 'active', ?, ?)",
    `prod_${sku}`,
    NOW,
    NOW,
  )
  run(
    db,
    `INSERT INTO product_translations (product_id, lang, name, slug, created_at, updated_at)
     VALUES (?, 'en', ?, ?, ?, ?)`,
    product,
    `Product ${sku}`,
    sku.toLowerCase(),
    NOW,
    NOW,
  )
  const variant = run(
    db,
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    `var_${sku}`,
    product,
    sku,
    tax,
    NOW,
    NOW,
  )
  const location = run(
    db,
    "INSERT INTO stock_locations (public_id, name, created_at, updated_at) VALUES (?, 'W', ?, ?)",
    `loc_${sku}`,
    NOW,
    NOW,
  )
  run(
    db,
    `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
     VALUES (?, ?, 0, ?, ?)`,
    channelId,
    location,
    NOW,
    NOW,
  )
  run(
    db,
    `INSERT INTO stock_levels (variant_id, location_id, on_hand, reserved, safety, created_at, updated_at)
     VALUES (?, ?, ?, 0, 0, ?, ?)`,
    variant,
    location,
    available,
    NOW,
    NOW,
  )
}

describeOnTargets("export loaders", (getDb) => {
  it("exports only the request channel's top customers with the PII name", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    const alpha = channel(db, "alpha")
    const beta = channel(db, "beta")
    const mine = customer(db, "cus_a", "alpha@example.com")
    const other = customer(db, "cus_b", "beta@example.com")
    order(db, "A-1", alpha, mine, 1200)
    order(db, "B-1", beta, other, 9000)

    const csv = await collectCsv(
      loaderFor(platform, "top_customers", alpha, { start: DAY_START, end: DAY_END }),
      "top_customers",
      100,
    )
    const text = csv.lines.join("\n")
    expect(csv.lines[0]).toBe("Customer,Name,Order count,Total,Currency")
    expect(text).toContain("cus_a")
    expect(text).toContain("alpha@example.com")
    expect(text).toContain("12.00")
    expect(text).not.toContain("cus_b")
  })

  it("exports low-stock variants for the request channel only", async () => {
    const db = getDb()
    const platform = sqlitePlatform(db)
    const alpha = channel(db, "alpha")
    const beta = channel(db, "beta")
    lowStock(db, alpha, "MUG-1", 0)
    lowStock(db, beta, "CUP-1", 0)

    const csv = await collectCsv(loaderFor(platform, "low_stock", alpha, null), "low_stock", 100)
    const text = csv.lines.join("\n")
    expect(csv.lines[0]).toBe("Variant,Product,SKU,Available")
    expect(text).toContain("MUG-1")
    expect(text).toContain("Product MUG-1")
    expect(text).not.toContain("CUP-1")
  })

  it("leaves an inactive warehouse out of low stock", async () => {
    const db = getDb()
    const alpha = channel(db, "alpha")
    lowStock(db, alpha, "OFF-1", 0)
    db.prepare("UPDATE stock_locations SET active = 0 WHERE public_id = 'loc_OFF-1'").run()

    const csv = await collectCsv(
      loaderFor(sqlitePlatform(db), "low_stock", alpha, null),
      "low_stock",
      100,
    )
    expect(csv.lines.join("\n")).not.toContain("OFF-1")
  })
})
