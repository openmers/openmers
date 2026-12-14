import { describe, expect, it } from "vitest"
import { companyHarness, count } from "./__testing__/harness"
import {
  addCompanyAddress,
  COMPANY_ADDRESS_LIMIT,
  removeCompanyAddress,
  updateCompanyAddress,
} from "./addresses"
import { createCompany } from "./createCompany"
import { getCompany } from "./getCompany"

const address = {
  type: "shipping" as const,
  label: "Main warehouse",
  contactName: "Ada Lovelace",
  addressLine1: "1 Main Street",
  addressLine2: "Dock 4",
  city: "Istanbul",
  region: "Marmara",
  district: "Kadikoy",
  postalCode: "34710",
  country: "tr",
  phone: "+14155550123",
}

describe("company addresses", () => {
  it("adds, reads, updates and removes an address; audit stores ids and type only", async () => {
    const h = await companyHarness()
    const company = await createCompany(h.ctx, { name: "Address Co" })
    const added = await addCompanyAddress(h.ctx, {
      companyPublicId: company.publicId,
      address,
    })
    expect(added.publicId).toMatch(/^cad_/)
    expect((await getCompany(h.ctx.platform, company.publicId))?.addresses).toMatchObject([
      { publicId: added.publicId, type: "shipping", country: "TR", city: "Istanbul" },
    ])

    const updated = await updateCompanyAddress(h.ctx, {
      companyPublicId: company.publicId,
      addressPublicId: added.publicId,
      address: { ...address, type: "billing", city: "Ankara" },
    })
    expect(updated.publicId).toBe(added.publicId)
    expect((await getCompany(h.ctx.platform, company.publicId))?.addresses).toMatchObject([
      { publicId: added.publicId, type: "billing", city: "Ankara" },
    ])

    const audit = h.conn
      .prepare("SELECT action, before, after FROM audit_log WHERE action LIKE 'companies:address%'")
      .all()
    expect(JSON.stringify(audit)).not.toContain(address.addressLine1)
    expect(JSON.stringify(audit)).not.toContain(address.contactName)
    expect(audit).toHaveLength(2)

    await removeCompanyAddress(h.ctx, {
      companyPublicId: company.publicId,
      addressPublicId: added.publicId,
    })
    expect((await getCompany(h.ctx.platform, company.publicId))?.addresses).toEqual([])
    expect(count(h.conn, "audit_log", "action = 'companies:address_remove'")).toBe(1)
  })

  it("refuses invalid input, a missing company and the 50-address limit", async () => {
    const h = await companyHarness()
    const company = await createCompany(h.ctx, { name: "Limit Co" })
    await expect(
      addCompanyAddress(h.ctx, {
        companyPublicId: company.publicId,
        address: { ...address, addressLine1: "", country: "TUR" },
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(
      addCompanyAddress(h.ctx, { companyPublicId: "com_missing", address }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })

    for (let i = 0; i < COMPANY_ADDRESS_LIMIT; i += 1) {
      await addCompanyAddress(h.ctx, { companyPublicId: company.publicId, address })
    }
    await expect(
      addCompanyAddress(h.ctx, { companyPublicId: company.publicId, address }),
    ).rejects.toMatchObject({ code: "LIMIT_EXCEEDED" })
    expect(count(h.conn, "company_addresses")).toBe(COMPANY_ADDRESS_LIMIT)
  })
})
