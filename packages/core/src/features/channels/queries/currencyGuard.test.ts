import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { ChannelError } from "../types"
import { updateChannel } from "./updateChannel"

const NOW = 1_700_000_000_000

function fixtures(db: Database.Database) {
  // Order and price rows need long FK chains; the guard only reads channel_id and currency.
  db.pragma("foreign_keys = OFF")
  let n = 0
  const run = (sql: string, ...args: unknown[]) =>
    Number(db.prepare(sql).run(...args).lastInsertRowid)
  return {
    channel: () =>
      run(
        `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
         VALUES (?, ?, 'TRY', '["TRY","EUR"]', '["en"]', ?, ?)`,
        `chn_${++n}`,
        `c${n}`,
        NOW,
        NOW,
      ),
    order: (channelId: number, currency: string) =>
      run(
        `INSERT INTO orders (public_id, number, channel_id, customer_id, reservation_id, currency,
           subtotal_net, tax_total, total_gross, discount_total, shipping_total, payment_status, lang,
           placed_at, updated_at)
         VALUES (?, ?, ?, 1, 1, ?, 1000, 0, 1000, 0, 0, 'awaiting', 'en', ?, ?)`,
        `ord_${++n}`,
        `N-${n}`,
        channelId,
        currency,
        NOW,
        NOW,
      ),
    market: (channelId: number, currency: string) =>
      run(
        `INSERT INTO markets (public_id, channel_id, name, currency, lang, created_at, updated_at)
         VALUES (?, ?, 'M', ?, 'en', ?, ?)`,
        `mkt_${++n}`,
        channelId,
        currency,
        NOW,
        NOW,
      ),
    price: (channelId: number, currency: string) => {
      const list = run(
        `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority, includes_tax,
           created_at, updated_at)
         VALUES (?, 'base', ?, ?, 'base', 0, 1, ?, ?)`,
        `prl_${++n}`,
        channelId,
        currency,
        NOW,
        NOW,
      )
      run(
        `INSERT INTO prices (price_list_id, variant_id, amount, currency, created_at, updated_at)
         VALUES (?, 1, 500, ?, ?, ?)`,
        list,
        currency,
        NOW,
        NOW,
      )
    },
  }
}

describeOnTargets("channel currency guard", (getDb) => {
  const setup = () => ({ p: sqlitePlatform(getDb()), f: fixtures(getDb()) })

  it("refuses a default currency change once an order exists", async () => {
    const { p, f } = setup()
    const ch = f.channel()
    f.order(ch, "TRY")
    const change = updateChannel(p, ch, { defaultCurrency: "EUR" }, NOW, 0)
    await expect(change).rejects.toBeInstanceOf(ChannelError)
    await expect(change).rejects.toMatchObject({ code: "IN_USE", status: 409 })
    // the same value is not a change
    expect(await updateChannel(p, ch, { defaultCurrency: "TRY" }, NOW, 0)).toBe(1)
  })

  it("allows a default currency change on a fresh channel", async () => {
    const { p, f } = setup()
    const ch = f.channel()
    expect(
      await updateChannel(p, ch, { defaultCurrency: "EUR", currencies: ["EUR"] }, NOW, 0),
    ).toBe(1)
  })

  it("refuses removing a currency buyers can still use; past orders and prices do not hold it", async () => {
    const { p, f } = setup()
    const ch = f.channel()
    f.order(ch, "EUR")
    f.price(ch, "EUR")
    const market = f.market(ch, "EUR")
    const remove = () => updateChannel(p, ch, { currencies: ["TRY"] }, NOW)
    await expect(remove()).rejects.toMatchObject({ code: "IN_USE" })
    // adding is allowed, and the same list again passes
    expect(await updateChannel(p, ch, { currencies: ["TRY", "EUR", "USD"] }, NOW)).toBe(1)
    expect(await updateChannel(p, ch, { currencies: ["TRY", "EUR", "USD"] }, NOW)).toBe(1)
    getDb().prepare("UPDATE markets SET enabled = 0 WHERE id = ?").run(market)
    expect(await remove()).toBe(1)
  })
})
