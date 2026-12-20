import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { sweepCartUploads } from "./sweepCartUploads"

const NOW = 1_700_000_000_000

function seed(db: Database.Database) {
  const run = (sql: string, ...args: unknown[]) =>
    Number(db.prepare(sql).run(...args).lastInsertRowid)
  const channel = run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
     VALUES ('chn_1', 'c1', 'USD', '["USD"]', '["en"]', ?, ?)`,
    NOW,
    NOW,
  )
  const method = run(
    `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
     VALUES ('pm', 'pm', 0, 'manual', ?, ?)`,
    NOW,
    NOW,
  )
  // An expired cart with an image; returns the cart id.
  const cartWithImage = (n: number) => {
    const cart = run(
      `INSERT INTO carts (public_id, channel_id, currency, status, expires_at, created_at, updated_at)
       VALUES (?, ?, 'USD', 'active', ?, ?, ?)`,
      `cart_${n}`,
      channel,
      NOW - 1,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO media (public_id, status, bucket, key, mime, owner_kind, owner_id, created_at, updated_at)
       VALUES (?, 'ready', 'private', ?, 'image/png', 'cart', ?, ?, ?)`,
      `med_${n}`,
      `private/${n}.png`,
      cart,
      NOW,
      NOW,
    )
    return cart
  }
  const pendingPayment = (cart: number) => {
    const reservation = run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
         payment_method_id, status, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, '{}', ?, 'payment_pending', ?, ?, ?)`,
      `rsv_${cart}`,
      cart,
      channel,
      method,
      NOW,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO pending_payments (reservation_id, payment_method_id, amount, currency, state,
         expires_at, created_at, updated_at) VALUES (?, ?, 1000, 'USD', 'pending', ?, ?, ?)`,
      reservation,
      method,
      NOW,
      NOW,
      NOW,
    )
  }
  return { cartWithImage, pendingPayment }
}

describeOnTargets("sweepCartUploads", (getDb) => {
  it("keeps images of an expired cart with a pending payment", async () => {
    const db = getDb()
    const s = seed(db)
    s.cartWithImage(1)
    s.pendingPayment(s.cartWithImage(2))

    expect(await sweepCartUploads({ platform: sqlitePlatform(db), now: NOW })).toBe(1)
    expect(db.prepare("SELECT public_id FROM media").pluck().all()).toEqual(["med_2"])
  })
})
