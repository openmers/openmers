import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../channels"
import { createGiftCard, listGiftCards, redeemGiftCard } from "./index"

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
         VALUES ('adm_gift1', 'Ada', 'ada-gift@example.com', 'active', ?, ?)`,
      )
      .run(NOW, NOW).lastInsertRowid,
  )
  const customerId = insertCustomer(conn, channelId, "cus_gift1", "gift@example.com")
  return { conn, p, channelId, adminId, customerId }
}

function insertCustomer(
  conn: Database.Database,
  channelId: number,
  publicId: string,
  email: string,
): number {
  const id = Number(
    conn
      .prepare(
        `INSERT INTO customers (public_id, email, email_normalized, source, state, created_at, updated_at)
         VALUES (?, ?, ?, 'checkout', 'active', ?, ?)`,
      )
      .run(publicId, email, email, NOW, NOW).lastInsertRowid,
  )
  conn
    .prepare("INSERT INTO customer_channels (customer_id, channel_id, created_at) VALUES (?, ?, ?)")
    .run(id, channelId, NOW)
  return id
}

function admin(s: Awaited<ReturnType<typeof setup>>) {
  return { type: "admin" as const, id: s.adminId, permissions: new Set<string>() }
}

describe("gift cards list", () => {
  it("lists unredeemed and redeemed cards with status and redemption fields", async () => {
    const s = await setup()
    const active = await createGiftCard(s.p, {
      amount: 1200,
      currency: "USD",
      channelId: s.channelId,
      actor: admin(s),
      now: NOW,
    })
    const toRedeem = await createGiftCard(s.p, {
      amount: 1500,
      currency: "USD",
      channelId: s.channelId,
      actor: admin(s),
      now: NOW + 1,
    })
    await redeemGiftCard(s.p, {
      customerId: s.customerId,
      code: toRedeem.code,
      channelId: s.channelId,
      now: NOW + 2,
    })
    const items = await listGiftCards(s.p, { channelId: s.channelId })
    expect(items.find((item) => item.publicId === active.giftCard.publicId)).toMatchObject({
      status: "active",
      redeemedAt: null,
      redeemedByCustomerId: null,
    })
    expect(items.find((item) => item.publicId === toRedeem.giftCard.publicId)).toMatchObject({
      status: "redeemed",
      redeemedAt: NOW + 2,
      redeemedByCustomerId: "cus_gift1",
    })
  })
})
