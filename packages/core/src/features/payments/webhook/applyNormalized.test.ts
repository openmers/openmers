import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../../fulfillment/__testing__/seed"
import { applyNormalized } from "./applyNormalized"

function setup(db: Database.Database) {
  const s = seed(db)
  const methodId = db.prepare("SELECT id FROM payment_methods").pluck().get() as number
  const channelId = db.prepare("SELECT id FROM channels").pluck().get() as number
  const reservation = (publicId: string, session: object | null) =>
    s.run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot, payment_method_id,
         status, expires_at, created_at, updated_at) VALUES (?, 0, ?, ?, ?, 'active', ?, ?, ?)`,
      publicId,
      channelId,
      JSON.stringify(session ? { providerSession: session } : {}),
      methodId,
      NOW + 500_000,
      NOW - 1_000,
      NOW - 1_000,
    )
  const status = (publicId: string) =>
    db.prepare("SELECT status FROM checkout_reservations WHERE public_id = ?").pluck().get(publicId)
  const fail = (reservationPublicId: string, retryable: boolean) =>
    applyNormalized(
      { platform: sqlitePlatform(db), now: NOW },
      { id: methodId },
      {
        kind: "release",
        eventId: `e:${reservationPublicId}`,
        reservationPublicId,
        retryable,
      },
    )
  return { reservation, status, fail }
}

describeOnTargets("applyNormalized retryable failure", (getDb) => {
  it("keeps the hold while the hosted session is still open", async () => {
    const t = setup(getDb())
    t.reservation("rsv_open", { reference: "tok", expiresAt: NOW + 1 })
    expect(await t.fail("rsv_open", true)).toEqual({ kind: "pending", changed: true })
    expect(t.status("rsv_open")).toBe("payment_pending")
  })

  it("releases once the session expired, without a session, or when not retryable", async () => {
    const t = setup(getDb())
    t.reservation("rsv_lapsed", { reference: "tok", expiresAt: NOW })
    t.reservation("rsv_nosession", null)
    t.reservation("rsv_final", { reference: "tok", expiresAt: NOW + 1 })
    expect(await t.fail("rsv_lapsed", true)).toEqual({ kind: "release", changed: true })
    expect(await t.fail("rsv_nosession", true)).toMatchObject({ kind: "release" })
    expect(await t.fail("rsv_final", false)).toMatchObject({ kind: "release" })
    expect(t.status("rsv_lapsed")).toBe("failed")
    expect(t.status("rsv_nosession")).toBe("failed")
    expect(t.status("rsv_final")).toBe("failed")
  })
})
