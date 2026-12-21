import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../channels"

export const NOW = 1_700_000_000_000

export async function setup() {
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

export function admin(s: Awaited<ReturnType<typeof setup>>) {
  return { type: "admin" as const, id: s.adminId, permissions: new Set<string>() }
}

export function ledgerRows(s: Awaited<ReturnType<typeof setup>>) {
  return s.conn
    .prepare("SELECT amount, currency, reason FROM store_credit_entries ORDER BY id")
    .all() as { amount: number; currency: string; reason: string }[]
}
