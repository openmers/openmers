import { describe, expect, it } from "vitest"
import { releaseReservationStatements } from "../../checkout"
import { insertCustomer, NOW, type Setup, setup } from "../merge/__testing__/seed"
import { CustomerError } from "../types"
import { anonymizeCustomer } from "./anonymizeCustomer"

const PII = {
  email: "x@example.com",
  addresses: { shipping: { city: "X" }, billing: { city: "X" } },
  customerNote: "ring twice",
}

function reservation(
  s: Setup,
  n: number,
  status: string,
  snapshot: Record<string, unknown>,
  expiresAt = NOW - 1,
): number {
  return Number(
    s.conn
      .prepare(
        `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
           payment_method_id, status, expires_at, created_at, updated_at)
         VALUES (?, 0, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        `rsv_r${n}`,
        s.channelId,
        JSON.stringify({ allocation: [], lines: [], ...PII, ...snapshot }),
        s.paymentMethodId,
        status,
        expiresAt,
        NOW,
        NOW,
      ).lastInsertRowid,
  )
}

const snapshotOf = (s: Setup, id: number) =>
  JSON.parse(
    s.conn
      .prepare("SELECT snapshot FROM checkout_reservations WHERE id = ?")
      .pluck()
      .get(id) as string,
  )
const statusOf = (s: Setup, id: number) =>
  s.conn.prepare("SELECT status FROM checkout_reservations WHERE id = ?").pluck().get(id)
const stateOf = (s: Setup, id: number) =>
  s.conn.prepare("SELECT state FROM customers WHERE id = ?").pluck().get(id)

async function erase(s: Setup, publicId: string, release = true) {
  return anonymizeCustomer(s.platform, {
    customerPublicId: publicId,
    channelId: s.channelId,
    now: NOW,
    releaseReservation: release ? releaseReservationStatements : undefined,
  })
}

async function blockedData(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(CustomerError)
  expect((error as CustomerError).code).toBe("ANONYMIZE_BLOCKED")
  return (error as CustomerError).data
}

describe("anonymizeCustomer reservations", () => {
  it.each([
    ["a started payment", "payment_pending", NOW - 1, true],
    ["a running hold", "active", NOW + 60_000, true],
    ["an expired hold without a releaser", "active", NOW - 1, false],
  ])("refuses on %s and changes nothing", async (_label, status, expiresAt, release) => {
    const s = await setup()
    const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const id = reservation(s, 1, status, { customerId: c.id }, expiresAt)

    const data = await blockedData(erase(s, c.publicId, release))

    expect(data).toMatchObject({ blockers: ["pending_payments"], pendingPayments: 1 })
    expect(stateOf(s, c.id)).toBe("active")
    expect(statusOf(s, id)).toBe(status)
    expect(snapshotOf(s, id).email).toBe(PII.email)
  })

  it("matches guest reservations by e-mail, case-insensitively", async () => {
    const s = await setup()
    const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const email = `${c.publicId}@example.com`.toUpperCase()
    reservation(s, 1, "payment_pending", { customerId: null, email })

    await blockedData(erase(s, c.publicId))
  })

  it("releases expired holds with their coupon usage and strips PII from closed snapshots", async () => {
    const s = await setup()
    const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const other = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const promo = Number(
      s.conn
        .prepare(
          `INSERT INTO promotions (public_id, name, enabled, priority, used, conditions, actions,
             stackable, created_at, updated_at)
           VALUES ('prm_r', 'P', 1, 0, 1, '[]', '[{"code":"linePercent","args":{"bp":1000}}]', 1, ?, ?)`,
        )
        .run(NOW, NOW).lastInsertRowid,
    )
    const open = reservation(s, 1, "active", { customerId: c.id })
    s.conn
      .prepare(
        `INSERT INTO promotion_usage (promotion_id, customer_id, email, reservation_id, created_at)
         VALUES (?, ?, 'x@example.com', ?, ?)`,
      )
      .run(promo, c.id, open, NOW)
    const closed = ["settled", "released", "expired", "failed"].map((status, i) =>
      reservation(s, i + 2, status, { customerId: c.id }),
    )
    const guest = reservation(s, 9, "expired", {
      customerId: null,
      email: `${c.publicId}@example.com`,
    })
    const foreign = reservation(s, 10, "expired", { customerId: other.id })

    expect((await erase(s, c.publicId)).changed).toBe(true)

    expect(statusOf(s, open)).toBe("released")
    expect(s.conn.prepare("SELECT count(*) FROM promotion_usage").pluck().get()).toBe(0)
    expect(s.conn.prepare("SELECT used FROM promotions WHERE id = ?").pluck().get(promo)).toBe(0)
    for (const id of [open, ...closed, guest]) {
      expect(snapshotOf(s, id)).toMatchObject({
        email: null,
        customerNote: null,
        addresses: { shipping: null, billing: null },
        allocation: [],
      })
    }
    expect(snapshotOf(s, closed[0] as number).customerId).toBe(c.id)
    expect(snapshotOf(s, foreign)).toMatchObject(PII)
  })

  it("refuses when a payment starts between the check and the batch", async () => {
    const s = await setup()
    const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const id = reservation(s, 1, "active", { customerId: c.id })
    const atomic = s.platform.atomic.bind(s.platform)
    s.platform.atomic = async (stmts) => {
      s.conn
        .prepare("UPDATE checkout_reservations SET status = 'payment_pending' WHERE id = ?")
        .run(id)
      return atomic(stmts)
    }

    const data = await blockedData(erase(s, c.publicId))

    expect(data).toMatchObject({ blockers: ["pending_payments"] })
    expect(stateOf(s, c.id)).toBe("active")
    expect(statusOf(s, id)).toBe("payment_pending")
    expect(snapshotOf(s, id).email).toBe(PII.email)
  })
})
