import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import type { OutboxJob } from "../../../jobs/types"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createCartReminderHandler } from "../../notify/handlers/cartReminder"
import { cartFixtures as fixtures, HOUR, NOW } from "./__testing__/cartFixtures"
import { remindAbandonedCarts } from "./remindAbandonedCarts"

function lastEvent(db: Database.Database): OutboxJob {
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

describeOnTargets("remindAbandonedCarts", (getDb) => {
  it("enqueues one reminder per cart and never a second one", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const f = fixtures(db)
    f.enable()
    const c = f.cart(f.customer())

    expect(await remindAbandonedCarts(p, { now: NOW })).toBe(1)
    expect(f.one("SELECT reminded_at FROM carts WHERE id = ?", c)).toBe(NOW)
    expect(await remindAbandonedCarts(p, { now: NOW + 48 * HOUR })).toBe(0)
    expect(f.events()).toBe(1)
  })

  it("does nothing while the setting is off (the default)", async () => {
    const db = getDb()
    const f = fixtures(db)
    f.cart(f.customer())
    expect(await remindAbandonedCarts(sqlitePlatform(db), { now: NOW })).toBe(0)
    expect(f.events()).toBe(0)
  })

  it("skips carts that are not eligible", async () => {
    const db = getDb()
    const f = fixtures(db)
    f.enable()
    f.cart(f.customer({ account: false })) // guest checkout customer
    f.cart(f.customer({ consent: false }))
    f.cart(f.customer({ email: " " }))
    f.cart(f.customer(), { lines: 0 })
    f.cart(f.customer(), { idleHours: 2 })
    f.cart(null)
    const converted = f.cart(f.customer())
    f.run(
      `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
       VALUES ('manual', 'Manual', 0, 'manual', ?, ?)`,
      NOW,
      NOW,
    )
    f.run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
         payment_method_id, status, expires_at, created_at, updated_at)
       VALUES ('rsv_1', ?, ?, '{}', 1, 'settled', ?, ?, ?)`,
      converted,
      f.channel,
      NOW,
      NOW,
      NOW,
    )
    expect(await remindAbandonedCarts(sqlitePlatform(db), { now: NOW })).toBe(0)
    expect(f.events()).toBe(0)
  })

  it("honours the delay setting and the batch limit", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const f = fixtures(db)
    f.enable()
    f.enable(48, "cart.abandonedReminder.delayHours")
    f.cart(f.customer())
    expect(await remindAbandonedCarts(p, { now: NOW })).toBe(0)
    f.cart(f.customer(), { idleHours: 49 })
    f.cart(f.customer(), { idleHours: 50 })
    expect(await remindAbandonedCarts(p, { now: NOW, limit: 1 })).toBe(1)
    expect(await remindAbandonedCarts(p, { now: NOW })).toBe(1)
  })

  it("the handler writes one escaped e-mail with the cart link, idempotently", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const f = fixtures(db)
    f.enable()
    f.cart(f.customer())
    await remindAbandonedCarts(p, { now: NOW })
    const job = lastEvent(db)
    await createCartReminderHandler({})(job, { platform: p, now: NOW })
    await createCartReminderHandler({})(job, { platform: p, now: NOW })
    const payload = JSON.parse(
      f.one("SELECT payload FROM outbox WHERE kind = 'notify'") as string,
    ) as { type: string; lang: string; data: { lines: unknown[]; url: string } }
    expect(f.one("SELECT count(*) FROM outbox WHERE kind = 'notify'")).toBe(1)
    expect(payload.type).toBe("cart_reminder")
    expect(payload.lang).toBe("en")
    expect(payload.data.lines).toEqual([{ name: "<b>Mug</b>", quantity: 2 }])
    expect(payload.data.url).toBe("https://shop.example.com/cart")
  })

  it("the handler sends nothing once consent is withdrawn", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const f = fixtures(db)
    f.enable()
    f.cart(f.customer())
    await remindAbandonedCarts(p, { now: NOW })
    f.run("UPDATE customer_consent_state SET status = 'withdrawn'")
    await createCartReminderHandler({})(lastEvent(db), { platform: p, now: NOW })
    expect(f.one("SELECT count(*) FROM outbox WHERE kind = 'notify'")).toBe(0)
  })
})
