import { describe, expect, it } from "vitest"
import { linkUserOnVerified } from "../account/linkUserOnVerified"
import { upsertCheckoutCustomer } from "../email/upsertCheckoutCustomer"
import { NOW, type Setup, setup } from "./__testing__/seed"
import { resolveMergeTarget } from "./resolveMergeTarget"

function ctx(s: Setup) {
  return { platform: s.platform, now: NOW, requestId: "req_test" }
}

async function guest(s: Setup, email: string) {
  return upsertCheckoutCustomer(ctx(s), { email, channelId: s.channelId })
}

/** What a merge leaves on the merged-away row (`mergeStatements`): its email stays. */
function markMerged(s: Setup, mergeId: number, keepId: number) {
  s.conn
    .prepare("UPDATE customers SET merged_into = ?, state = 'disabled' WHERE id = ?")
    .run(keepId, mergeId)
}

function verifiedUser(s: Setup, email: string): number {
  return Number(
    s.conn
      .prepare(
        `INSERT INTO users (name, email, email_verified, created_at, updated_at)
         VALUES ('', ?, 1, ?, ?)`,
      )
      .run(email, NOW, NOW).lastInsertRowid,
  )
}

function userIdOf(s: Setup, customerId: number) {
  return s.conn.prepare("SELECT user_id FROM customers WHERE id = ?").pluck().get(customerId)
}

describe("merged customers keep their email but never receive new links", () => {
  it("follows a merge chain to the final row and gives up on a cycle", async () => {
    const s = await setup()
    const a = await guest(s, "a@example.com")
    const b = await guest(s, "b@example.com")
    const c = await guest(s, "c@example.com")
    markMerged(s, a.customerId, b.customerId)
    markMerged(s, b.customerId, c.customerId)
    expect((await resolveMergeTarget(s.platform.db, a.customerId))?.id).toBe(c.customerId)

    markMerged(s, c.customerId, a.customerId)
    expect(await resolveMergeTarget(s.platform.db, a.customerId)).toBeNull()
  })

  it("checkout with a merged-away email attaches to the merge target and its channel", async () => {
    const s = await setup()
    const merged = await guest(s, "old@example.com")
    const keep = await guest(s, "new@example.com")
    markMerged(s, merged.customerId, keep.customerId)

    const again = await upsertCheckoutCustomer(ctx(s), {
      email: "Old@Example.com",
      channelId: s.otherChannelId,
    })
    expect(again).toEqual({ customerId: keep.customerId, publicId: keep.publicId, created: false })
    const linked = s.conn
      .prepare("SELECT 1 FROM customer_channels WHERE customer_id = ? AND channel_id = ?")
      .pluck()
      .get(keep.customerId, s.otherChannelId)
    expect(linked).toBe(1)
  })

  it("a verified user of a merged-away email binds to the active target, not the disabled row", async () => {
    const s = await setup()
    const merged = await guest(s, "old@example.com")
    const keep = await guest(s, "new@example.com")
    markMerged(s, merged.customerId, keep.customerId)
    const userId = verifiedUser(s, "old@example.com")

    const linked = await linkUserOnVerified(ctx(s), { userId, channelId: s.channelId })
    expect(linked).toEqual({ customerId: keep.customerId, publicId: keep.publicId })
    expect(userIdOf(s, merged.customerId)).toBeNull()
    expect(userIdOf(s, keep.customerId)).toBe(userId)
  })

  it("binds nothing when the target is already bound or not active", async () => {
    const s = await setup()
    const merged = await guest(s, "old@example.com")
    const keep = await guest(s, "new@example.com")
    markMerged(s, merged.customerId, keep.customerId)
    const owner = verifiedUser(s, "new@example.com")
    expect((await linkUserOnVerified(ctx(s), { userId: owner }))?.customerId).toBe(keep.customerId)

    const other = verifiedUser(s, "old@example.com")
    expect(await linkUserOnVerified(ctx(s), { userId: other })).toBeNull()
    expect(userIdOf(s, merged.customerId)).toBeNull()

    s.conn
      .prepare("UPDATE customers SET user_id = NULL, state = 'disabled' WHERE id = ?")
      .run(keep.customerId)
    expect(await linkUserOnVerified(ctx(s), { userId: other })).toBeNull()
    expect(userIdOf(s, keep.customerId)).toBeNull()
  })
})
