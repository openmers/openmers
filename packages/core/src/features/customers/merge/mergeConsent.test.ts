import { describe, expect, it } from "vitest"
import { NOW, type Setup, seedPair, setup } from "./__testing__/seed"
import { mergeCustomers } from "./mergeCustomers"

function state(s: Setup, customerId: number, purpose: string, status: string, at: number) {
  s.conn
    .prepare(
      `INSERT INTO customer_consent_state (customer_id, channel, purpose, status, updated_at)
       VALUES (?, 'email', ?, ?, ?)`,
    )
    .run(customerId, purpose, status, at)
}

describe("mergeCustomers consent state", () => {
  it("keeps the newer state per key and lets withdrawn win a tie", async () => {
    const s = await setup()
    const { keep, merge } = seedPair(s)
    // marketing: the source withdrew later than the keeper granted
    state(s, keep.id, "marketing", "granted", NOW - 2000)
    state(s, merge.id, "marketing", "withdrawn", NOW - 1000)
    // analytics: same instant, withdrawn on the keeper must stay
    state(s, keep.id, "analytics", "withdrawn", NOW - 500)
    state(s, merge.id, "analytics", "granted", NOW - 500)

    await mergeCustomers(s.platform, {
      keepPublicId: keep.publicId,
      mergePublicId: merge.publicId,
      channelId: s.channelId,
      now: NOW + 1,
    })

    expect(
      s.conn
        .prepare(
          `SELECT customer_id, purpose, status, updated_at FROM customer_consent_state
           ORDER BY purpose`,
        )
        .raw()
        .all(),
    ).toEqual([
      [keep.id, "analytics", "withdrawn", NOW - 500],
      [keep.id, "marketing", "withdrawn", NOW - 1000],
    ])
  })

  it("an older source state does not override the keeper", async () => {
    const s = await setup()
    const { keep, merge } = seedPair(s)
    state(s, keep.id, "marketing", "withdrawn", NOW - 1000)
    state(s, merge.id, "marketing", "granted", NOW - 2000)

    await mergeCustomers(s.platform, {
      keepPublicId: keep.publicId,
      mergePublicId: merge.publicId,
      channelId: s.channelId,
      now: NOW + 1,
    })

    expect(
      s.conn.prepare("SELECT customer_id, status FROM customer_consent_state").raw().all(),
    ).toEqual([[keep.id, "withdrawn"]])
  })
})
