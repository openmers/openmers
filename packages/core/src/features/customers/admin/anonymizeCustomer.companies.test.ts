import type Database from "better-sqlite3"
import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, setup } from "../merge/__testing__/seed"
import { anonymizeCustomer } from "./anonymizeCustomer"

function addCompanyMembership(conn: Database.Database, customerId: number): void {
  const companyId = Number(
    conn
      .prepare(
        `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
         VALUES ('com_anon', 'Anon Co', 'approved', 0, ?, ?)`,
      )
      .run(NOW, NOW).lastInsertRowid,
  )
  conn
    .prepare(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
       VALUES ('cmb_anon', ?, ?, 'buyer', ?, ?)`,
    )
    .run(companyId, customerId, NOW, NOW)
}

describe("anonymizeCustomer company memberships", () => {
  it("removes the customer's memberships while keeping the company row", async () => {
    const s = await setup()
    const customer = insertCustomer(s.conn, { channelIds: [s.channelId] })
    addCompanyMembership(s.conn, customer.id)

    await anonymizeCustomer(s.platform, {
      customerPublicId: customer.publicId,
      channelId: s.channelId,
      now: NOW,
    })

    expect(s.conn.prepare("SELECT count(*) FROM company_members").pluck().get()).toBe(0)
    expect(s.conn.prepare("SELECT count(*) FROM companies").pluck().get()).toBe(1)
  })
})
