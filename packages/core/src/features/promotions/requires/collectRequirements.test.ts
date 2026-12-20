import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { CUSTOMER_ORDER_COUNT } from "../operations/conditions/firstOrder"
import type { CompiledPromotion } from "../types"
import { collectRequirements } from "./collectRequirements"

const NOW = 1_700_000_000_000

describeOnTargets("promotion requirements", (getDb) => {
  it("counts a customer's orders across channels, leaving cancelled ones out", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const run = (sql: string, ...args: unknown[]) =>
      Number(db.prepare(sql).run(...args).lastInsertRowid)
    const channel = (code: string) =>
      run(
        `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
         VALUES (?, ?, 'USD', '["USD"]', '["en"]', ?, ?)`,
        `chn_${code}`,
        code,
        NOW,
        NOW,
      )
    const main = channel("main")
    const other = channel("other")
    const pm = run(
      `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
       VALUES ('pm', 'pm', 0, 'manual', ?, ?)`,
      NOW,
      NOW,
    )
    const customerId = run(
      `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
       VALUES ('cus_1', 'c@example.com', 'c@example.com', 'checkout', ?, ?)`,
      NOW,
      NOW,
    )
    let n = 0
    const order = (channelId: number, state: string) => {
      n += 1
      const reservation = run(
        `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
           payment_method_id, status, expires_at, created_at, updated_at)
         VALUES (?, 0, ?, '{}', ?, 'settled', ?, ?, ?)`,
        `rsv_${n}`,
        channelId,
        pm,
        NOW,
        NOW,
        NOW,
      )
      run(
        `INSERT INTO orders (public_id, number, channel_id, customer_id, reservation_id, currency,
           subtotal_net, tax_total, total_gross, discount_total, shipping_total, state,
           payment_status, lang, placed_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'USD', 0, 0, 0, 0, 0, ?, 'awaiting', 'en', ?, ?)`,
        `ord_${n}`,
        String(n),
        channelId,
        customerId,
        reservation,
        state,
        NOW,
        NOW,
      )
    }
    const promotion = { requires: [CUSTOMER_ORDER_COUNT] } as unknown as CompiledPromotion
    const req = collectRequirements(p, [promotion], { customerId })
    const orderCount = async () => req.read(await p.batch(req.queries))[CUSTOMER_ORDER_COUNT]

    expect(await orderCount()).toBe(0)
    // A cancelled (failed or abandoned) order does not use up the first-order condition.
    order(main, "cancelled")
    expect(await orderCount()).toBe(0)
    // Any live order counts, in whichever channel it was placed.
    order(other, "placed")
    order(main, "completed")
    expect(await orderCount()).toBe(2)
  })
})
