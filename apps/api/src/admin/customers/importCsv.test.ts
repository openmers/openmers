import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { crmSetup } from "./__testing__/crm"

afterEach(closeAll)

const CSV = `First Name,Last Name,Email,Accepts Email Marketing,Default Address Address1,Default Address City,Default Address Country Code,Default Address Zip,Phone,Tags
Ada,Lovelace,Ada@Example.com,yes,1 Main St,London,GB,SW1A 1AA,,"VIP Müşteri, wholesale"
Bob,,bob@example.com,no,,,,,,
,,not-an-email,yes,,,,,,
,,,no,,,,,+905551112233,`

describe("admin customers importCsv", () => {
  it("previews, writes and leaves the second run unchanged", async () => {
    const t = await crmSetup()
    const all = (sql: string) => t.h.sqlite.write.prepare(sql).all()
    const count = () => all("SELECT id FROM customers").length
    const before = count()
    const preview = await t.asCrm("importCsv", { csv: CSV, dryRun: true })
    expect(preview.status).toBe(200)
    expect(preview.body.counts).toEqual({ created: 2, updated: 0, unchanged: 0, failed: 2 })
    expect(count()).toBe(before)

    const done = await t.asCrm("importCsv", { csv: CSV })
    expect(done.body.counts).toEqual({ created: 2, updated: 0, unchanged: 0, failed: 2 })
    expect(done.body.rows).toMatchObject([
      { line: 2, ok: true },
      { line: 3, ok: true },
      { line: 4, ok: false },
      { line: 5, ok: false },
    ])
    expect(
      all(`SELECT c.first_name, a.city, a.country, c.default_shipping_address_id = a.id AS main
        FROM customers c JOIN addresses a ON a.customer_id = c.id
        WHERE c.email_normalized = 'ada@example.com'`),
    ).toEqual([{ first_name: "Ada", city: "London", country: "GB", main: 1 }])
    expect(
      all(`SELECT tag FROM customer_tags WHERE customer_id =
        (SELECT id FROM customers WHERE email_normalized = 'ada@example.com') ORDER BY tag`),
    ).toEqual([{ tag: "vip-musteri" }, { tag: "wholesale" }])
    const consents = () => all("SELECT status, source, reason FROM consents")
    expect(consents()).toContainEqual({
      status: "granted",
      source: "admin",
      reason: "customer import",
    })
    const agreed = consents().length

    const again = await t.asCrm("importCsv", { csv: CSV })
    expect(again.body.counts).toEqual({ created: 0, updated: 0, unchanged: 2, failed: 2 })
    expect(consents()).toHaveLength(agreed)

    const more = await t.asCrm("importCsv", {
      csv: "email,first name,last name\nbob@example.com,Robert,Ross",
    })
    expect(more.body.counts).toMatchObject({ updated: 1 })
    expect(
      all("SELECT first_name, last_name FROM customers WHERE email_normalized = 'bob@example.com'"),
    ).toEqual([{ first_name: "Bob", last_name: "Ross" }])
  })
})
