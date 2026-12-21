import type Database from "better-sqlite3"
import type { OutboxJob } from "../../../jobs/types"

export const NOW = 1_700_000_000_000
export const HOUR = 3_600_000

/** One channel, one product and a signed-in customer with marketing consent and an idle cart. */
export function fixtures(db: Database.Database) {
  let n = 0
  const run = (sql: string, ...args: unknown[]) =>
    Number(db.prepare(sql).run(...args).lastInsertRowid)
  const channel = run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, default_lang, langs,
       created_at, updated_at) VALUES ('chn_1', 'web', 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO channel_domains (channel_id, domain, is_primary, created_at, updated_at)
     VALUES (?, 'shop.example.com', 1, ?, ?)`,
    channel,
    NOW,
    NOW,
  )
  const product = run(
    "INSERT INTO products (public_id, created_at, updated_at) VALUES ('prod_1', ?, ?)",
    NOW,
    NOW,
  )
  run(
    `INSERT INTO product_translations (product_id, lang, name, slug, created_at, updated_at)
     VALUES (?, 'en', '<b>Mug</b>', 'mug', ?, ?)`,
    product,
    NOW,
    NOW,
  )
  const category = run(
    "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('std', 'std', ?, ?)",
    NOW,
    NOW,
  )
  const variant = run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at, updated_at)
     VALUES ('var_1', ?, 'MUG-1', ?, ?, ?)`,
    product,
    category,
    NOW,
    NOW,
  )
  const customer = (opts: { account?: boolean; consent?: boolean; email?: string } = {}) => {
    const i = ++n
    const email = opts.email ?? `c${i}@example.com`
    const user =
      opts.account === false
        ? null
        : run(
            "INSERT INTO users (name, email, created_at, updated_at) VALUES ('U', ?, ?, ?)",
            `u${i}@example.com`,
            NOW,
            NOW,
          )
    const id = run(
      `INSERT INTO customers (public_id, email, email_normalized, first_name, user_id, source,
         created_at, updated_at) VALUES (?, ?, ?, 'Ada', ?, 'register', ?, ?)`,
      `cus_${i}`,
      email,
      `${email}#${i}`,
      user,
      NOW,
      NOW,
    )
    if (opts.consent !== false) {
      run(
        `INSERT INTO customer_consent_state (customer_id, channel, purpose, status, updated_at)
         VALUES (?, 'email', 'marketing', 'granted', ?)`,
        id,
        NOW,
      )
    }
    return id
  }
  const cart = (
    customerId: number | null,
    opts: { idleHours?: number; lines?: number; channelId?: number } = {},
  ) => {
    const id = run(
      `INSERT INTO carts (public_id, channel_id, customer_id, currency, expires_at, created_at,
         updated_at) VALUES (?, ?, ?, 'USD', ?, ?, ?)`,
      `cart_${++n}`,
      opts.channelId ?? channel,
      customerId,
      NOW + 30 * 24 * HOUR,
      NOW,
      NOW - (opts.idleHours ?? 25) * HOUR,
    )
    if ((opts.lines ?? 1) > 0) {
      run(
        `INSERT INTO cart_lines (cart_id, variant_id, quantity, line_key, created_at, updated_at)
         VALUES (?, ?, 2, '', ?, ?)`,
        id,
        variant,
        NOW,
        NOW,
      )
    }
    return id
  }
  const enable = (value: unknown = true, key = "cart.abandonedReminder.enabled") =>
    run(
      `INSERT INTO settings (scope, scope_id, key, value, created_at, updated_at)
       VALUES ('channel', ?, ?, ?, ?, ?)`,
      channel,
      key,
      JSON.stringify(value),
      NOW,
      NOW,
    )
  const one = (sql: string, ...args: unknown[]) =>
    db
      .prepare(sql)
      .pluck()
      .get(...args)
  const events = () => one("SELECT count(*) FROM outbox WHERE event = 'cart.reminder'") as number
  return { channel, customer, cart, enable, one, events, run }
}

export function lastEvent(db: Database.Database): OutboxJob {
  const row = db
    .prepare("SELECT id, public_id, payload FROM outbox WHERE event = 'cart.reminder' LIMIT 1")
    .get() as { id: number; public_id: string; payload: string }
  return {
    id: row.id,
    publicId: row.public_id,
    kind: "event",
    topic: "cart.reminder",
    payload: JSON.parse(row.payload) as Record<string, unknown>,
    appInstallationId: null,
    attempts: 0,
  }
}
