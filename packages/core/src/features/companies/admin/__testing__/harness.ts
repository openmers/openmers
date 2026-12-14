import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { sqlitePlatform } from "../../../__testing__/sqlitePlatform"
import type { CompanyAdminCtx } from "../types"

export const NOW = 1_700_000_000_000
let seq = 0

export type CompanyHarness = {
  conn: Database.Database
  ctx: CompanyAdminCtx
}

function insertCustomer(conn: Database.Database, label: string): { id: number; publicId: string } {
  const publicId = `cus_company${++seq}`
  const id = Number(
    conn
      .prepare(
        `INSERT INTO customers (public_id, email, email_normalized, source, state, created_at, updated_at)
         VALUES (?, ?, ?, 'admin', 'active', ?, ?)`,
      )
      .run(publicId, `${label}-${seq}@example.com`, `${label}-${seq}@example.com`, NOW, NOW)
      .lastInsertRowid,
  )
  return { id, publicId }
}

/** Real SQLite with migrations, two customers and an admin `Ctx` for company writes. */
export async function companyHarness(): Promise<CompanyHarness & { customers: string[] }> {
  const conn = openTestDb()
  const platform = sqlitePlatform(conn)
  const customers = [insertCustomer(conn, "one"), insertCustomer(conn, "two")]
  return {
    conn,
    customers: customers.map((customer) => customer.publicId),
    ctx: {
      platform,
      actor: {
        type: "admin",
        id: 1,
        permissions: new Set(["customers:read", "customers:write"]),
      },
      now: NOW,
      requestId: "req_companies",
    },
  }
}

export function count(db: Database.Database, table: string, where = "1 = 1"): number {
  return db.prepare(`SELECT count(*) FROM ${table} WHERE ${where}`).pluck().get() as number
}
