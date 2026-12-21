import type Database from "better-sqlite3"

export const NOW = 1_700_000_000_000

export function seed(db: Database.Database) {
  let n = 0
  const run = (sql: string, ...args: unknown[]) =>
    Number(db.prepare(sql).run(...args).lastInsertRowid)
  const channel = run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
     VALUES ('chn_1', 'c1', 'USD', '["USD"]', '["en"]', ?, ?)`,
    NOW,
    NOW,
  )
  const pm = run(
    `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
     VALUES ('pm', 'pm', 0, 'manual', ?, ?)`,
    NOW,
    NOW,
  )
  return {
    run,
    reservation: (status = "active") =>
      run(
        `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
           payment_method_id, status, expires_at, created_at, updated_at)
         VALUES (?, 0, ?, '{}', ?, ?, ?, ?, ?)`,
        `rsv_${++n}`,
        channel,
        pm,
        status,
        NOW,
        NOW,
        NOW,
      ),
    customer: () =>
      run(
        `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
         VALUES (?, ?, ?, 'checkout', ?, ?)`,
        `cus_${++n}`,
        `c${n}@example.com`,
        `c${n}@example.com`,
        NOW,
        NOW,
      ),
    promotion: (usageLimit: number | null, perCustomerLimit: number | null = null) =>
      run(
        `INSERT INTO promotions (public_id, name, enabled, priority, usage_limit, per_customer_limit,
           conditions, actions, stackable, created_at, updated_at)
         VALUES (?, 'P', 1, 0, ?, ?, '[{"code":"firstOrder","args":{}}]',
           '[{"code":"linePercent","args":{"bp":1000}}]', 1, ?, ?)`,
        `prm_${++n}`,
        usageLimit,
        perCustomerLimit,
        NOW,
        NOW,
      ),
    channel,
  }
}
