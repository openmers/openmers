import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../../channels"
import { resolveCompanyPriceListId } from "./companyPriceList"

const NOW = 1_700_000_000_000
let seq = 0

async function setup() {
  const conn = openTestDb()
  const p = sqlitePlatform(conn)
  await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
  const channelId = conn
    .prepare("SELECT id FROM channels WHERE code = 'main'")
    .pluck()
    .get() as number
  const priceListId = conn
    .prepare(
      `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority, includes_tax,
         created_at, updated_at) VALUES (?, 'Contract', ?, 'USD', 'contract', 0, 0, ?, ?)`,
    )
    .run(`pl_contract_${++seq}`, channelId, NOW, NOW).lastInsertRowid as number
  return { conn, p, priceListId }
}

function customer(conn: Database.Database): number {
  const n = ++seq
  return Number(
    conn
      .prepare(
        `INSERT INTO customers (public_id, email, email_normalized, source, state, created_at, updated_at)
         VALUES (?, ?, ?, 'checkout', 'active', ?, ?)`,
      )
      .run(`cus_cpl_${n}`, `cpl-${n}@example.com`, `cpl-${n}@example.com`, NOW, NOW)
      .lastInsertRowid,
  )
}

function company(
  conn: Database.Database,
  status: "approved" | "pending" | "suspended",
  priceListId: number | null,
): number {
  const n = ++seq
  return Number(
    conn
      .prepare(
        `INSERT INTO companies (public_id, name, status, price_list_id, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
      )
      .run(`com_cpl_${n}`, `Company ${n}`, status, priceListId, NOW, NOW).lastInsertRowid,
  )
}

function member(
  conn: Database.Database,
  companyId: number,
  customerId: number,
  role = "buyer",
): void {
  conn
    .prepare(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(`cmb_cpl_${++seq}`, companyId, customerId, role, NOW, NOW)
}

describe("resolveCompanyPriceListId", () => {
  it("returns the price list of an approved company the customer belongs to", async () => {
    const s = await setup()
    const customerId = customer(s.conn)
    const companyId = company(s.conn, "approved", s.priceListId)
    member(s.conn, companyId, customerId)

    expect(await resolveCompanyPriceListId(s.p, { customerId })).toBe(s.priceListId)
    expect(await resolveCompanyPriceListId(s.p, { customerId, companyId })).toBe(s.priceListId)
  })

  it("returns null for an unapproved membership (pending or suspended)", async () => {
    const s = await setup()
    for (const status of ["pending", "suspended"] as const) {
      const customerId = customer(s.conn)
      const companyId = company(s.conn, status, s.priceListId)
      member(s.conn, companyId, customerId)

      expect(await resolveCompanyPriceListId(s.p, { customerId })).toBeNull()
      expect(await resolveCompanyPriceListId(s.p, { customerId, companyId })).toBeNull()
    }
  })

  it("returns null when the customer belongs to more than one approved company without an explicit id", async () => {
    const s = await setup()
    const customerId = customer(s.conn)
    const first = company(s.conn, "approved", s.priceListId)
    const second = company(s.conn, "approved", s.priceListId)
    member(s.conn, first, customerId)
    member(s.conn, second, customerId)

    expect(await resolveCompanyPriceListId(s.p, { customerId })).toBeNull()
    expect(await resolveCompanyPriceListId(s.p, { customerId, companyId: first })).toBe(
      s.priceListId,
    )
  })

  it("returns null for a company without a price list and for a non-member", async () => {
    const s = await setup()
    const companyId = company(s.conn, "approved", null)
    const stranger = customer(s.conn)
    member(s.conn, companyId, customer(s.conn))

    expect(await resolveCompanyPriceListId(s.p, { customerId: stranger })).toBeNull()
    expect(await resolveCompanyPriceListId(s.p, { customerId: stranger, companyId })).toBeNull()
  })

  it("without an explicit id, only a member who can order gets the list (buyer, admin)", async () => {
    const s = await setup()
    for (const [role, expected] of [
      ["buyer", true],
      ["admin", true],
      ["viewer", false],
      ["approver", false],
    ] as const) {
      const customerId = customer(s.conn)
      member(s.conn, company(s.conn, "approved", s.priceListId), customerId, role)
      expect(await resolveCompanyPriceListId(s.p, { customerId })).toBe(
        expected ? s.priceListId : null,
      )
    }
  })
})
