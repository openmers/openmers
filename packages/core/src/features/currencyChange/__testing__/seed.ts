import type Database from "better-sqlite3"

export const NOW = 1_700_000_000_000

/** A main channel in dollars with a price list, and helpers to add what holds amounts. */
export function seed(db: Database.Database) {
  const insert = (table: string, values: Record<string, unknown>) => {
    const row = { created_at: NOW, updated_at: NOW, ...values }
    const columns = db.pragma(`table_info(${table})`) as { name: string }[]
    const names = Object.keys(row).filter((key) => columns.some((column) => column.name === key))
    return Number(
      db
        .prepare(`INSERT INTO ${table} (${names}) VALUES (${names.map((name) => `@${name}`)})`)
        .run(row).lastInsertRowid,
    )
  }
  const channel = (code: string) =>
    insert("channels", {
      public_id: `chn_${code}`,
      code,
      default_currency: "USD",
      currencies: '["USD","TRY"]',
      default_lang: "en",
      langs: '["en"]',
      is_default: code === "main" ? 1 : 0,
      min_order_amounts: '{"USD":1000}',
    })
  const main = channel("main")
  const list = (currency: string, extra = {}) =>
    insert("price_lists", {
      public_id: `pl_${currency}_${Object.keys(extra).length}`,
      name: currency,
      channel_id: main,
      currency,
      type: "base",
      priority: 0,
      includes_tax: 1,
      ...extra,
    })
  const usd = list("USD")
  db.prepare("UPDATE channels SET default_price_list_id = ?").run(usd)
  const tax = insert("tax_categories", { code: "standard", name: "S" })
  const variant = (sku: string, prices: [number, string, number][]) => {
    const product = insert("products", { public_id: `prd_${sku}`, status: "active" })
    insert("product_translations", {
      product_id: product,
      lang: "en",
      name: `Name ${sku}`,
      slug: sku,
    })
    insert("product_channels", { product_id: product, channel_id: main })
    const id = insert("product_variants", {
      public_id: `var_${sku}`,
      product_id: product,
      sku,
      tax_category_id: tax,
      position: 0,
    })
    for (const [price_list_id, currency, amount] of prices) {
      insert("prices", { price_list_id, variant_id: id, currency, amount })
    }
    return id
  }
  const shipping = (name: string, calculator_code: string, args: object, checker?: object) => {
    const id = insert("shipping_methods", {
      public_id: `shm_${name}`,
      name,
      calculator_code,
      calculator_args: JSON.stringify(args),
      checker_code: checker ? "limits" : null,
      checker_args: checker ? JSON.stringify(checker) : null,
      tax_category_id: tax,
    })
    insert("shipping_method_channels", { shipping_method_id: id, channel_id: main })
    return id
  }
  const read = (sql: string) => db.prepare(sql).pluck().get()
  const json = (sql: string) => JSON.parse(String(read(sql)))
  return { insert, channel, main, list, usd, variant, shipping, read, json }
}
