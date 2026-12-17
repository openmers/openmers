import { openTestDb } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../channels"
import { createGiftCard, listGiftCards } from "./index"

const NOW = 1_700_000_000_000

async function setup() {
  const conn = openTestDb()
  const p = sqlitePlatform(conn)
  await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
  const channelId = conn
    .prepare("SELECT id FROM channels WHERE code = 'main'")
    .pluck()
    .get() as number
  const adminId = Number(
    conn
      .prepare(
        `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
         VALUES ('adm_gift2', 'Ada', 'ada-gift2@example.com', 'active', ?, ?)`,
      )
      .run(NOW, NOW).lastInsertRowid,
  )
  return { p, channelId, adminId }
}

describe("gift cards list search", () => {
  it("filters by code_last4, note, and treats % as a literal", async () => {
    const s = await setup()
    const actor = { type: "admin" as const, id: s.adminId, permissions: new Set<string>() }
    const percent = await createGiftCard(s.p, {
      amount: 1000,
      currency: "USD",
      note: "50% off launch",
      channelId: s.channelId,
      actor,
      now: NOW,
    })
    const plain = await createGiftCard(s.p, {
      amount: 2000,
      currency: "USD",
      note: "Holiday bonus",
      channelId: s.channelId,
      actor,
      now: NOW + 1,
    })

    const byLast4 = await listGiftCards(s.p, {
      channelId: s.channelId,
      q: plain.giftCard.codeLast4,
    })
    expect(byLast4.map((x) => x.publicId)).toContain(plain.giftCard.publicId)

    const byNote = await listGiftCards(s.p, { channelId: s.channelId, q: "HOLIDAY" })
    expect(byNote.map((x) => x.publicId)).toEqual([plain.giftCard.publicId])

    const none = await listGiftCards(s.p, { channelId: s.channelId, q: "no-such-thing" })
    expect(none).toEqual([])

    const literalPercent = await listGiftCards(s.p, { channelId: s.channelId, q: "%" })
    expect(literalPercent.map((x) => x.publicId)).toEqual([percent.giftCard.publicId])

    const literalUnderscore = await listGiftCards(s.p, { channelId: s.channelId, q: "_" })
    expect(literalUnderscore).toEqual([])
  })
})
