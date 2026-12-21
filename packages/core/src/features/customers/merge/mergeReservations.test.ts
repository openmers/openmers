import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, type Setup, setup } from "./__testing__/seed"
import { mergeCustomers } from "./mergeCustomers"
import { OPEN_RESERVATION_BLOCKER, previewMerge } from "./previewMerge"

let seq = 0
function reservation(s: Setup, status: string, snapshot: object, expiresAt = NOW + 60_000) {
  return Number(
    s.conn
      .prepare(
        `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
           payment_method_id, status, expires_at, created_at, updated_at)
         VALUES (?, 0, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        `rsv_mr${++seq}`,
        s.channelId,
        JSON.stringify({ allocation: [], lines: [], ...snapshot }),
        s.paymentMethodId,
        status,
        expiresAt,
        NOW,
        NOW,
      ).lastInsertRowid,
  )
}

async function pair() {
  const s = await setup()
  const keep = insertCustomer(s.conn, { channelIds: [s.channelId] })
  const merge = insertCustomer(s.conn, { channelIds: [s.channelId] })
  const input = {
    keepPublicId: keep.publicId,
    mergePublicId: merge.publicId,
    channelId: s.channelId,
    now: NOW,
  }
  return { s, keep, merge, input }
}

const mergedInto = (s: Setup, id: number) =>
  s.conn.prepare("SELECT merged_into FROM customers WHERE id = ?").pluck().get(id)

describe("merge with checkout reservations", () => {
  it.each([
    ["active source", "active", "merge", {}],
    ["payment_pending past its hold", "payment_pending", "merge", { expiresAt: NOW - 1 }],
    ["active on the keeper", "active", "keep", {}],
    ["store credit hold only", "active", "credit", {}],
  ])("blocks preview and merge on an open reservation (%s)", async (_, status, who, opt) => {
    const { s, keep, merge, input } = await pair()
    const snapshot =
      who === "credit"
        ? { storeCredit: { customerId: merge.id } }
        : { customerId: who === "keep" ? keep.id : merge.id }
    reservation(s, status, snapshot, (opt as { expiresAt?: number }).expiresAt)

    const preview = await previewMerge(s.platform, input)
    expect(preview.canMerge).toBe(false)
    expect(preview.blockers).toEqual([OPEN_RESERVATION_BLOCKER])
    await expect(mergeCustomers(s.platform, input)).rejects.toMatchObject({
      code: "MERGE_BLOCKED",
    })
    expect(mergedInto(s, merge.id)).toBeNull()
  })

  it("blocks an active reservation past its hold while a manual payment is pending", async () => {
    const { s, merge, input } = await pair()
    const id = reservation(s, "active", { customerId: merge.id }, NOW - 1)
    s.conn
      .prepare(
        `INSERT INTO pending_payments (reservation_id, payment_method_id, amount, currency, state,
           expires_at, created_at, updated_at) VALUES (?, ?, 1000, 'USD', 'pending', ?, ?, ?)`,
      )
      .run(id, s.paymentMethodId, NOW + 60_000, NOW, NOW)

    expect((await previewMerge(s.platform, input)).blockers).toEqual([OPEN_RESERVATION_BLOCKER])
  })

  it.each([
    ["settled", NOW + 60_000],
    ["failed", NOW + 60_000],
    ["expired", NOW - 1],
    ["active", NOW - 1],
  ])("does not block on a %s reservation (expires %d)", async (status, expiresAt) => {
    const { s, keep, merge, input } = await pair()
    reservation(s, status, { customerId: merge.id }, expiresAt)

    expect((await previewMerge(s.platform, input)).canMerge).toBe(true)
    await mergeCustomers(s.platform, input)
    expect(mergedInto(s, merge.id)).toBe(keep.id)
  })

  it("refuses at write time when a checkout starts after the preview", async () => {
    const { s, merge, input } = await pair()
    const racing = {
      ...s.platform,
      atomic: async (stmts: Parameters<typeof s.platform.atomic>[0]) => {
        reservation(s, "payment_pending", { customerId: merge.id })
        return s.platform.atomic(stmts)
      },
    }

    await expect(mergeCustomers(racing, input)).rejects.toMatchObject({ code: "MERGE_BLOCKED" })
    expect(mergedInto(s, merge.id)).toBeNull()
  })
})
