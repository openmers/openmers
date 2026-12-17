import { openTestDb } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../channels"
import { getBalance } from "../storeCredit"
import { createGiftCard, redeemGiftCard } from "./index"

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
  const customerId = Number(
    conn
      .prepare(
        `INSERT INTO customers (public_id, email, email_normalized, source, state, created_at, updated_at)
         VALUES ('cus_gift2', 'gift2@example.com', 'gift2@example.com', 'checkout', 'active', ?, ?)`,
      )
      .run(NOW, NOW).lastInsertRowid,
  )
  conn
    .prepare("INSERT INTO customer_channels (customer_id, channel_id, created_at) VALUES (?, ?, ?)")
    .run(customerId, channelId, NOW)
  return { conn, p, channelId, adminId, customerId }
}

function admin(s: Awaited<ReturnType<typeof setup>>) {
  return { type: "admin" as const, id: s.adminId, permissions: new Set<string>() }
}

describe("gift card concurrent redeem", () => {
  it("lets exactly one of two concurrent redeems win", async () => {
    const s = await setup()
    const { code } = await createGiftCard(s.p, {
      amount: 1200,
      currency: "USD",
      channelId: s.channelId,
      actor: admin(s),
      now: NOW,
    })
    const run = () =>
      redeemGiftCard(s.p, {
        customerId: s.customerId,
        code,
        channelId: s.channelId,
        now: NOW + 5,
      })
    const results = await Promise.allSettled([run(), run()])
    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1)
    const rejected = results.find((item) => item.status === "rejected") as PromiseRejectedResult
    expect(rejected.reason).toMatchObject({
      code: "INVALID_INPUT",
      message: "invalid gift card code",
    })
    const count = s.conn
      .prepare("SELECT count(*) FROM store_credit_entries")
      .pluck()
      .get() as number
    expect(count).toBe(1)
    expect(await getBalance(s.p, s.customerId, "USD")).toBe(1200)
  })
})
