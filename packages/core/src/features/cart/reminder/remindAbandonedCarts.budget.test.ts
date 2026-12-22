import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createCartReminderHandler } from "../../notify/handlers/cartReminder"
import { remindAbandonedCarts } from "./remindAbandonedCarts"
import { fixtures, lastEvent, NOW } from "./remindAbandonedCarts.fixtures"

describeOnTargets("remindAbandonedCarts", (getDb) => {
  it("reminds a cart whose only reservation failed and the handler delivers it", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const f = fixtures(db)
    f.enable()
    const cart = f.cart(f.customer())
    f.run(
      `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
       VALUES ('manual', 'Manual', 0, 'manual', ?, ?)`,
      NOW,
      NOW,
    )
    f.run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
         payment_method_id, status, expires_at, created_at, updated_at)
       VALUES ('rsv_failed', ?, ?, '{}', 1, 'failed', ?, ?, ?)`,
      cart,
      f.channel,
      NOW,
      NOW,
      NOW,
    )
    expect(await remindAbandonedCarts(p, { now: NOW })).toBe(1)
    await createCartReminderHandler({})(lastEvent(db), { platform: p, now: NOW })
    expect(f.one("SELECT count(*) FROM outbox WHERE kind = 'notify'")).toBe(1)
  })

  it("splits the budget fairly so a busy channel does not starve the next one", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const f = fixtures(db)
    f.enable()
    const busy = f.customer()
    for (let i = 0; i < 150; i++) f.cart(busy)
    const other = f.run(
      `INSERT INTO channels (public_id, code, default_currency, currencies, default_lang, langs,
         created_at, updated_at) VALUES ('chn_2', 'wholesale', 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
      NOW,
      NOW,
    )
    f.run(
      `INSERT INTO settings (scope, scope_id, key, value, created_at, updated_at)
       VALUES ('channel', ?, 'cart.abandonedReminder.enabled', 'true', ?, ?)`,
      other,
      NOW,
      NOW,
    )
    const otherCart = f.cart(f.customer(), { channelId: other })

    expect(await remindAbandonedCarts(p, { now: NOW })).toBe(51)
    expect(f.one("SELECT reminded_at FROM carts WHERE id = ?", otherCart)).toBe(NOW)
    expect(f.events()).toBe(51)
  })
})
