import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../channels"
import { adjustStoreCredit } from "./adjust"
import { getBalance, listEntries } from "./read"
import { StoreCreditError } from "./types"

const NOW = 1_700_000_000_000

async function setup() {
  const conn = openTestDb()
  const p = sqlitePlatform(conn)
  await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
  const channelId = conn
    .prepare("SELECT id FROM channels WHERE code = 'main'")
    .pluck()
    .get() as number
  const adminId = insertAdmin(conn)
  const customer = insertCustomer(conn, channelId)
  return { conn, p, channelId, adminId, customer }
}

function insertAdmin(conn: Database.Database): number {
  return Number(
    conn
      .prepare(
        `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
         VALUES ('adm_credit1', 'Ada', 'ada-credit@example.com', 'active', ?, ?)`,
      )
      .run(NOW, NOW).lastInsertRowid,
  )
}

function insertCustomer(conn: Database.Database, channelId: number) {
  const publicId = "cus_credit1"
  const id = Number(
    conn
      .prepare(
        `INSERT INTO customers (public_id, email, email_normalized, source, state, created_at, updated_at)
         VALUES (?, ?, ?, 'checkout', 'active', ?, ?)`,
      )
      .run(publicId, "credit@example.com", "credit@example.com", NOW, NOW).lastInsertRowid,
  )
  conn
    .prepare("INSERT INTO customer_channels (customer_id, channel_id, created_at) VALUES (?, ?, ?)")
    .run(id, channelId, NOW)
  return { id, publicId }
}

function input(
  s: Awaited<ReturnType<typeof setup>>,
  amount: number,
  reason = "Goodwill",
): Parameters<typeof adjustStoreCredit>[1] {
  return {
    customerId: s.customer.publicId,
    channelId: s.channelId,
    currency: "USD",
    amount,
    reason,
    now: NOW,
    requestId: "req_credit",
    actor: { type: "admin", id: s.adminId, permissions: new Set<string>() },
  }
}

describe("store credit", () => {
  it("grants, sums and lists ledger entries newest first", async () => {
    const s = await setup()
    expect(await getBalance(s.p, s.customer.id, "USD")).toBe(0)

    const grant = await adjustStoreCredit(s.p, input(s, 1500, "  Welcome  "))
    expect(grant.balance).toBe(1500)
    expect(grant.entry.publicId).toMatch(/^scr_/)
    expect(grant.entry.reason).toBe("Welcome")

    const spend = await adjustStoreCredit(s.p, input(s, -500, "Order credit"))
    expect(spend.balance).toBe(1000)
    expect(await getBalance(s.p, s.customer.id, "USD")).toBe(1000)

    const entries = await listEntries(s.p, s.customer.id, "USD")
    expect(entries.map((e) => e.amount)).toEqual([-500, 1500])
    expect(entries.map((e) => e.reason)).toEqual(["Order credit", "Welcome"])
  })

  it("rejects zero amounts, overlong reasons and negative balances", async () => {
    const s = await setup()
    await adjustStoreCredit(s.p, input(s, 1000))

    await expect(adjustStoreCredit(s.p, input(s, 0))).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(adjustStoreCredit(s.p, input(s, 10, "x".repeat(201)))).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(adjustStoreCredit(s.p, input(s, -1001))).rejects.toMatchObject({
      code: "CONFLICT",
    })
    expect(await getBalance(s.p, s.customer.id, "USD")).toBe(1000)
  })

  it("allows only one of two concurrent debits to spend the balance", async () => {
    const s = await setup()
    await adjustStoreCredit(s.p, input(s, 1000))

    const results = await Promise.allSettled([
      adjustStoreCredit(s.p, input(s, -1000, "Debit A")),
      adjustStoreCredit(s.p, input(s, -1000, "Debit B")),
    ])
    const fulfilled = results.filter((r) => r.status === "fulfilled")
    const rejected = results.filter((r) => r.status === "rejected")
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    expect(await getBalance(s.p, s.customer.id, "USD")).toBe(0)
    const entries = await listEntries(s.p, s.customer.id, "USD")
    expect(entries.filter((e) => e.amount === -1000)).toHaveLength(1)
    const audits = s.conn
      .prepare("SELECT count(*) FROM audit_log WHERE action = ?")
      .pluck()
      .get("customers:credit.adjust") as number
    expect(audits).toBe(2)
  })

  it("returns and audits the balance after the write when another entry lands first", async () => {
    const s = await setup()
    await adjustStoreCredit(s.p, input(s, 1000))
    const racing: typeof s.p = {
      ...s.p,
      atomic: async (statements) => {
        // a concurrent grant between the balance read and the guarded insert
        s.conn
          .prepare(
            `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount,
               currency, reason, created_at) VALUES ('scr_race', ?, ?, 300, 'USD', 'Race', ?)`,
          )
          .run(s.channelId, s.customer.id, NOW)
        return s.p.atomic(statements)
      },
    }
    const result = await adjustStoreCredit(racing, input(s, -200, "Debit"))
    const ledger = await getBalance(s.p, s.customer.id, "USD")
    expect(ledger).toBe(1100)
    expect(result.balance).toBe(ledger)
    const after = JSON.parse(
      s.conn
        .prepare("SELECT after FROM audit_log WHERE action = ? ORDER BY seq DESC LIMIT 1")
        .pluck()
        .get("customers:credit.adjust") as string,
    )
    expect(after).toMatchObject({ amount: -200, reason: "Debit", balance: 1100 })
  })

  it("writes an audit row and rejects unknown customers", async () => {
    const s = await setup()
    await adjustStoreCredit(s.p, input(s, 250))
    const row = s.conn
      .prepare("SELECT action, entity_public_id FROM audit_log WHERE action = ?")
      .get("customers:credit.adjust") as { action: string; entity_public_id: string } | undefined
    expect(row).toEqual({
      action: "customers:credit.adjust",
      entity_public_id: s.customer.publicId,
    })

    await expect(
      adjustStoreCredit(s.p, { ...input(s, 10), customerId: "cus_missing" }),
    ).rejects.toBeInstanceOf(StoreCreditError)
  })
})
