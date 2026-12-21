import { describeOnTargets } from "@openmers/test-utils"
import { expect, it, vi } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../../fulfillment/__testing__/seed"
import { sweepExpired } from "./sweepExpired"

describeOnTargets("sweepExpired", (getDb) => {
  it("releases later expired reservations when one release throws", async () => {
    const db = getDb()
    const s = seed(db)
    const methodId = db.prepare("SELECT id FROM payment_methods").pluck().get() as number
    const reserve = (publicId: string, snapshot: string, expiresAt: number) =>
      s.run(
        `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
           payment_method_id, status, expires_at, created_at, updated_at)
         VALUES (?, 0, ?, ?, ?, 'active', ?, ?, ?)`,
        publicId,
        s.channel,
        snapshot,
        methodId,
        expiresAt,
        NOW,
        NOW,
      )
    reserve("rsv_broken", `{"allocation":[null]}`, NOW - 2)
    reserve("rsv_ok", "{}", NOW - 1)
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const ctx = { platform: sqlitePlatform(db), now: NOW }
    expect(await sweepExpired(ctx, { methodIds: [methodId] })).toBe(1)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("rsv_broken"))
    warn.mockRestore()
    const status = (id: string) =>
      db.prepare("SELECT status FROM checkout_reservations WHERE public_id = ?").pluck().get(id)
    expect(status("rsv_ok")).toBe("expired")
    expect(status("rsv_broken")).toBe("active")
  })

  it("pages past a permanently failing reservation when it fills the limit", async () => {
    const db = getDb()
    const s = seed(db)
    const methodId = db.prepare("SELECT id FROM payment_methods").pluck().get() as number
    const reserve = (publicId: string, snapshot: string, expiresAt: number) =>
      s.run(
        `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
           payment_method_id, status, expires_at, created_at, updated_at)
         VALUES (?, 0, ?, ?, ?, 'active', ?, ?, ?)`,
        publicId,
        s.channel,
        snapshot,
        methodId,
        expiresAt,
        NOW,
        NOW,
      )
    reserve("rsv_broken_a", `{"allocation":[null]}`, NOW - 3)
    reserve("rsv_broken_b", `{"allocation":[null]}`, NOW - 3)
    reserve("rsv_ok", "{}", NOW - 1)
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const ctx = { platform: sqlitePlatform(db), now: NOW }
    expect(await sweepExpired(ctx, { methodIds: [methodId], limit: 1 })).toBe(1)
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
    const status = (id: string) =>
      db.prepare("SELECT status FROM checkout_reservations WHERE public_id = ?").pluck().get(id)
    expect(status("rsv_ok")).toBe("expired")
    expect(status("rsv_broken_a")).toBe("active")
  })
})
