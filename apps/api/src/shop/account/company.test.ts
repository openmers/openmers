import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, signedIn } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const APPLICATION = { name: "Acme Ltd", taxId: "1111111114", taxIdType: "TR" }

describe("shop account company application", () => {
  it("refuses guests on read and apply", async () => {
    const h = await commerceHarness(closers)
    const guest = h.client()
    expect((await guest.call("shop/account/company/get")).status).toBe(401)
    expect((await guest.call("shop/account/company/apply", APPLICATION)).status).toBe(401)
    expect(h.one<number>("SELECT count(*) FROM companies")).toBe(0)
  })

  it("creates one pending company with the applicant as admin and refuses a second application", async () => {
    const h = await commerceHarness(closers)
    const customer = await signedIn(h, "owner@example.com")
    expect((await customer.call("shop/account/company/get")).json).toEqual({
      company: null,
      companies: [],
    })

    const applied = await customer.call("shop/account/company/apply", {
      name: " Acme Ltd ",
      taxId: "1111111114",
      taxIdType: "tr",
    })
    expect(applied.status).toBe(200)
    expect(applied.json).toMatchObject({
      ok: true,
      company: {
        id: expect.stringMatching(/^com_/),
        name: "Acme Ltd",
        status: "pending",
        role: "admin",
      },
    })
    expect(applied.json.company).not.toHaveProperty("publicId")
    expect(
      h.one<number>(
        "SELECT count(*) FROM company_members WHERE role = 'admin' AND customer_id = (SELECT id FROM customers WHERE email = 'owner@example.com')",
      ),
    ).toBe(1)
    expect(h.one<number>("SELECT count(*) FROM audit_log WHERE action = 'companies:apply'")).toBe(1)

    const second = await customer.call("shop/account/company/apply", {
      ...APPLICATION,
      name: "Second Co",
    })
    expect(second.status).toBe(409)
    expect(second.json).toMatchObject({ code: "CONFLICT" })
    expect(h.one<number>("SELECT count(*) FROM companies")).toBe(1)

    expect((await customer.call("shop/account/company/get")).json).toMatchObject({
      company: { name: "Acme Ltd", status: "pending", role: "admin" },
    })
  })

  it("checks the tax id format", async () => {
    const h = await commerceHarness(closers)
    const customer = await signedIn(h, "tax@example.com")
    const bad = await customer.call("shop/account/company/apply", { ...APPLICATION, taxId: "123" })
    expect(bad.status).toBe(400)
    expect(bad.json).toMatchObject({ code: "INVALID_INPUT" })
    expect(h.one<number>("SELECT count(*) FROM companies")).toBe(0)
  })

  it("returns payment terms and price list name for the company membership", async () => {
    const h = await commerceHarness(closers)
    const withTerms = await signedIn(h, "terms@example.com")
    const plain = await signedIn(h, "plain@example.com")

    await plain.call("shop/account/company/apply", APPLICATION)
    const plainGet = await plain.call("shop/account/company/get")
    expect(plainGet.json.company).toMatchObject({
      paymentTermsDays: null,
      priceListName: null,
    })

    const customerId = h.one<number>(
      "SELECT id FROM customers WHERE email = ?",
      "terms@example.com",
    )
    const priceListId = h.run(
      `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority,
         includes_tax, created_at, updated_at)
       VALUES ('pl_terms', 'Wholesale List', (SELECT id FROM channels LIMIT 1), 'USD', 'contract', 0,
         0, ?, ?)`,
      h.clock.now,
      h.clock.now,
    )
    const companyId = h.run(
      `INSERT INTO companies (public_id, name, status, payment_terms_days, price_list_id, version,
         created_at, updated_at) VALUES ('com_terms', 'Terms Co', 'approved', 30, ?, 0, ?, ?)`,
      priceListId,
      h.clock.now,
      h.clock.now,
    )
    h.run(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
       VALUES ('cmb_terms', ?, ?, 'buyer', ?, ?)`,
      companyId,
      customerId,
      h.clock.now,
      h.clock.now,
    )

    const got = await withTerms.call("shop/account/company/get")
    expect(got.status).toBe(200)
    expect(got.json.company).toMatchObject({
      id: "com_terms",
      name: "Terms Co",
      status: "approved",
      role: "buyer",
      paymentTermsDays: 30,
      priceListName: "Wholesale List",
    })
  })
})
