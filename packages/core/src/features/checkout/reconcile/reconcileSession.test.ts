import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { afterEach, expect, it, vi } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../../fulfillment/__testing__/seed"
import type { Normalized } from "../../payments/port/paymentHandler"
import type { PaymentMethod } from "../../payments/registry/paymentMethods"
import { reconcileJob, SESSION_GRACE_MS } from "./reconcileJob"

type Lookup = (reference: string) => Normalized

function setup(db: Database.Database, lookup: Lookup) {
  const s = seed(db)
  const methodId = db.prepare("SELECT id FROM payment_methods").pluck().get() as number
  const channelId = db.prepare("SELECT id FROM channels").pluck().get() as number
  const reservation = (publicId: string, session: object | null, updatedAt = NOW - 1_000_000) =>
    s.run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot, payment_method_id,
         status, expires_at, created_at, updated_at) VALUES (?, 0, ?, ?, ?, 'active', ?, ?, ?)`,
      publicId,
      channelId,
      JSON.stringify(session ? { providerSession: session } : {}),
      methodId,
      NOW - 500_000,
      NOW - 1_000_000,
      updatedAt,
    )
  const fetchStatus = vi.fn(async (_ctx: unknown, reference: string) => lookup(reference))
  const payments = {
    all: () => [{ id: methodId, handler: { fetchStatus }, args: {} } as unknown as PaymentMethod],
  }
  const status = (publicId: string) =>
    db.prepare("SELECT status FROM checkout_reservations WHERE public_id = ?").pluck().get(publicId)
  return {
    ctx: { platform: sqlitePlatform(db), now: NOW },
    payments,
    reservation,
    fetchStatus,
    status,
  }
}

const pending = (reservationPublicId: string): Normalized => ({
  kind: "pending",
  eventId: "e",
  reservationPublicId,
})

afterEach(() => {
  vi.restoreAllMocks()
})

describeOnTargets("reconcileJob provider session", (getDb) => {
  it("looks the reservation up by the stored provider reference", async () => {
    const t = setup(getDb(), () => pending("rsv_a"))
    t.reservation("rsv_a", { reference: "tok_a" })
    await reconcileJob(t.ctx, { payments: t.payments })
    expect(t.fetchStatus.mock.calls[0]?.[1]).toBe("tok_a")
  })

  it("rotates failing rows to the back so the rest get a turn", async () => {
    const t = setup(getDb(), (reference) => {
      if (reference === "rsv_old") throw new Error("unknown token")
      return pending(reference)
    })
    vi.spyOn(console, "warn").mockImplementation(() => {})
    t.reservation("rsv_old", null, NOW - 2_000_000)
    t.reservation("rsv_new", null)
    await reconcileJob(t.ctx, { payments: t.payments, limit: 1 })
    await reconcileJob({ ...t.ctx, now: NOW + 1 }, { payments: t.payments, limit: 1 })
    expect(t.fetchStatus.mock.calls.map((c) => c[1])).toEqual(["rsv_old", "rsv_new"])
  })

  it("releases a still-unpaid hold only well past the provider session expiry", async () => {
    const t = setup(getDb(), (reference) => {
      if (reference === "tok_err") throw new Error("provider down")
      return pending(reference.replace("tok_", "rsv_"))
    })
    vi.spyOn(console, "warn").mockImplementation(() => {})
    const lapsed = NOW - SESSION_GRACE_MS
    t.reservation("rsv_late", { reference: "tok_late", expiresAt: lapsed })
    t.reservation("rsv_fresh", { reference: "tok_fresh", expiresAt: lapsed + 1 })
    t.reservation("rsv_err", { reference: "tok_err", expiresAt: lapsed - 1 })
    t.reservation("rsv_unknown", null)
    const result = await reconcileJob(t.ctx, { payments: t.payments })
    expect(result.changed).toBe(3)
    expect(t.status("rsv_late")).toBe("expired")
    // not yet past the grace: only marked pending, still holding
    expect(t.status("rsv_fresh")).toBe("payment_pending")
    // ambiguous lookup and unknown provider expiry keep holding
    expect(t.status("rsv_err")).toBe("active")
    expect(t.status("rsv_unknown")).toBe("payment_pending")
  })
})
