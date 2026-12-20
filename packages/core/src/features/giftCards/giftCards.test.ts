import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../channels"
import { getBalance } from "../storeCredit"
import { createGiftCard, listGiftCards, redeemGiftCard, voidGiftCard } from "./index"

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

function ledgerRows(s: Awaited<ReturnType<typeof setup>>) {
  return s.conn
    .prepare("SELECT amount, currency, reason FROM store_credit_entries ORDER BY id")
    .all() as { amount: number; currency: string; reason: string }[]
}

describe("gift cards", () => {
  it("creates a card with a grouped code and stores only the hash", async () => {
    const s = await setup()
    const created = await createGiftCard(s.p, {
      amount: 2500,
      currency: "usd",
      note: "  Birthday  ",
      expiresAt: NOW + 86_400_000,
      channelId: s.channelId,
      actor: admin(s),
      now: NOW,
      requestId: "req_gift",
    })
    expect(created.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
    const letters = created.code.replaceAll("-", "")
    expect(created.giftCard).toMatchObject({
      amount: 2500,
      currency: "USD",
      note: "Birthday",
      status: "active",
      codeLast4: letters.slice(-4),
    })
    expect(created.giftCard.publicId).toMatch(/^gft_/)
    const row = s.conn
      .prepare("SELECT code_hash, code_last4, status FROM gift_cards WHERE public_id = ?")
      .get(created.giftCard.publicId) as { code_hash: string; code_last4: string; status: string }
    expect(row.code_hash).toHaveLength(64)
    expect(row.code_hash).not.toContain(letters)
    const audit = s.conn
      .prepare("SELECT action, after FROM audit_log WHERE action = 'giftCards:create'")
      .get() as { action: string; after: string }
    expect(audit.after).not.toContain(letters)
    const items = await listGiftCards(s.p, { channelId: s.channelId })
    expect(items.map((item) => item.publicId)).toEqual([created.giftCard.publicId])
  })

  it("rejects invalid create inputs", async () => {
    const s = await setup()
    const base = {
      amount: 100,
      currency: "USD",
      channelId: s.channelId,
      actor: admin(s),
      now: NOW,
    }
    await expect(createGiftCard(s.p, { ...base, amount: 0 })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(createGiftCard(s.p, { ...base, note: "x".repeat(201) })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(createGiftCard(s.p, { ...base, currency: "US" })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(
      createGiftCard(s.p, { ...base, actor: { type: "anonymous", permissions: new Set() } }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" })
    for (const expiresAt of [0, -1, 1.5, NOW - 1, NOW])
      await expect(createGiftCard(s.p, { ...base, expiresAt })).rejects.toMatchObject({
        code: "INVALID_INPUT",
      })
  })

  it("redeems once into store credit and rejects a second redeem generically", async () => {
    const s = await setup()
    const { code, giftCard } = await createGiftCard(s.p, {
      amount: 1800,
      currency: "USD",
      channelId: s.channelId,
      actor: admin(s),
      now: NOW,
    })
    const redeemed = await redeemGiftCard(s.p, {
      customerId: s.customerId,
      code: ` ${code.toLowerCase()} `,
      channelId: s.channelId,
      now: NOW + 1,
    })
    expect(redeemed).toEqual({ amount: 1800, currency: "USD", balance: 1800 })
    expect(await getBalance(s.p, s.customerId, "USD")).toBe(1800)
    expect(ledgerRows(s)).toEqual([
      { amount: 1800, currency: "USD", reason: `Gift card ••••${giftCard.codeLast4}` },
    ])
    const row = s.conn
      .prepare(
        "SELECT status, redeemed_by_customer_id, redeemed_at FROM gift_cards WHERE public_id = ?",
      )
      .get(giftCard.publicId) as {
      status: string
      redeemed_by_customer_id: number
      redeemed_at: number
    }
    expect(row).toEqual({
      status: "redeemed",
      redeemed_by_customer_id: s.customerId,
      redeemed_at: NOW + 1,
    })
    const again = await redeemGiftCard(s.p, {
      customerId: s.customerId,
      code,
      channelId: s.channelId,
      now: NOW + 2,
    }).catch((error) => error)
    expect(again).toMatchObject({ code: "INVALID_INPUT", message: "invalid gift card code" })
    expect(ledgerRows(s)).toHaveLength(1)
  })

  it("answers wrong, malformed, expired and void codes with the same error", async () => {
    const s = await setup()
    const expired = await createGiftCard(s.p, {
      amount: 500,
      currency: "USD",
      channelId: s.channelId,
      actor: admin(s),
      now: NOW,
      expiresAt: NOW + 1,
    })
    const voided = await createGiftCard(s.p, {
      amount: 500,
      currency: "USD",
      channelId: s.channelId,
      actor: admin(s),
      now: NOW,
    })
    await voidGiftCard(s.p, {
      publicId: voided.giftCard.publicId,
      channelId: s.channelId,
      actor: admin(s),
      now: NOW + 1,
    })
    const attempts = ["GIFT-CARD-0000-0000", "not-a-code", expired.code, voided.code]
    for (const code of attempts) {
      const error = await redeemGiftCard(s.p, {
        customerId: s.customerId,
        code,
        channelId: s.channelId,
        now: NOW + 2,
      }).catch((failure) => failure)
      expect(error).toMatchObject({ code: "INVALID_INPUT", message: "invalid gift card code" })
    }
    expect(ledgerRows(s)).toHaveLength(0)
  })

  it("voids only active cards and audits the void", async () => {
    const s = await setup()
    const { code, giftCard } = await createGiftCard(s.p, {
      amount: 900,
      currency: "USD",
      channelId: s.channelId,
      actor: admin(s),
      now: NOW,
    })
    const after = await voidGiftCard(s.p, {
      publicId: giftCard.publicId,
      channelId: s.channelId,
      actor: admin(s),
      now: NOW + 1,
      requestId: "req_void",
    })
    expect(after.status).toBe("void")
    const audit = s.conn
      .prepare("SELECT action, entity_public_id FROM audit_log WHERE action = 'giftCards:void'")
      .get()
    expect(audit).toEqual({ action: "giftCards:void", entity_public_id: giftCard.publicId })
    await expect(
      voidGiftCard(s.p, {
        publicId: giftCard.publicId,
        channelId: s.channelId,
        actor: admin(s),
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    await expect(
      voidGiftCard(s.p, {
        publicId: "gft_missing",
        channelId: s.channelId,
        actor: admin(s),
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
    await expect(
      redeemGiftCard(s.p, {
        customerId: s.customerId,
        code,
        channelId: s.channelId,
        now: NOW + 2,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })
})
