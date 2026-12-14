import type Database from "better-sqlite3"
import { describe, expect, it } from "vitest"
import { companyHarness, count, NOW } from "../../companies/admin/__testing__/harness"
import { createCompany } from "../../companies/admin/createCompany"
import { addCompanyMember } from "../../companies/admin/members"
import { updateCompany } from "../../companies/admin/updateCompany"
import { createNotifyHandlers } from "./index"

function eventJob(conn: Database.Database, event: string) {
  const row = conn
    .prepare(
      `SELECT id, public_id, kind, event, payload, app_installation_id, attempts
       FROM outbox WHERE event = ? ORDER BY id LIMIT 1`,
    )
    .get(event) as Record<string, unknown>
  return {
    id: Number(row.id),
    publicId: String(row.public_id),
    kind: row.kind as "event",
    topic: String(row.event),
    payload: JSON.parse(String(row.payload)) as Record<string, unknown>,
    appInstallationId: null,
    attempts: Number(row.attempts),
  }
}

describe("company decision notifications", () => {
  it("pending -> approved notifies only admin members once, a retry adds nothing", async () => {
    const h = await companyHarness()
    const company = await createCompany(h.ctx, { name: "Acme" })
    const adminEmail = h.conn
      .prepare("SELECT email FROM customers WHERE public_id = ?")
      .pluck()
      .get(h.customers[0]) as string
    await addCompanyMember(h.ctx, {
      companyPublicId: company.publicId,
      customerPublicId: h.customers[0] as string,
      role: "admin",
    })
    await addCompanyMember(h.ctx, {
      companyPublicId: company.publicId,
      customerPublicId: h.customers[1] as string,
      role: "viewer",
    })

    await updateCompany(h.ctx, {
      publicId: company.publicId,
      version: 0,
      patch: { status: "approved" },
    })
    expect(count(h.conn, "outbox", "event = 'company.approved'")).toBe(1)
    const job = eventJob(h.conn, "company.approved")
    const handler = createNotifyHandlers()["company.approved"]
    if (!handler) throw new Error("missing company.approved handler")
    await handler(job, { platform: h.ctx.platform, now: NOW })
    await handler(job, { platform: h.ctx.platform, now: NOW })

    const rows = h.conn
      .prepare(
        `SELECT json_extract(payload, '$.recipient') AS recipient
         FROM outbox WHERE kind = 'notify' AND json_extract(payload, '$.type') = 'company_approved'`,
      )
      .all() as { recipient: string }[]
    expect(rows.map((row) => row.recipient)).toEqual([adminEmail])

    // approved -> suspended is not a pending decision, so it queues no second mail.
    await updateCompany(h.ctx, {
      publicId: company.publicId,
      version: 1,
      patch: { status: "suspended" },
    })
    expect(count(h.conn, "outbox", "event LIKE 'company.%'")).toBe(1)
  })

  it("pending -> suspended queues the rejected event and mails once", async () => {
    const h = await companyHarness()
    const company = await createCompany(h.ctx, { name: "Beta" })
    await addCompanyMember(h.ctx, {
      companyPublicId: company.publicId,
      customerPublicId: h.customers[0] as string,
      role: "admin",
    })
    await updateCompany(h.ctx, {
      publicId: company.publicId,
      version: 0,
      patch: { status: "suspended" },
    })
    expect(count(h.conn, "outbox", "event = 'company.rejected'")).toBe(1)
    const job = eventJob(h.conn, "company.rejected")
    const handler = createNotifyHandlers()["company.rejected"]
    if (!handler) throw new Error("missing company.rejected handler")
    await handler(job, { platform: h.ctx.platform, now: NOW })
    await handler(job, { platform: h.ctx.platform, now: NOW })
    expect(
      count(
        h.conn,
        "outbox",
        "kind = 'notify' AND json_extract(payload, '$.type') = 'company_rejected'",
      ),
    ).toBe(1)
  })
})
