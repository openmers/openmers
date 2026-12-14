import { describe, expect, it } from "vitest"
import { companyHarness, count, NOW } from "./__testing__/harness"
import { createCompany } from "./createCompany"
import { getCompany } from "./getCompany"
import { listCompanies } from "./listCompanies"
import { addCompanyMember, removeCompanyMember, updateCompanyMember } from "./members"
import { updateCompany } from "./updateCompany"

describe("company admin", () => {
  it("creates pending companies, validates a typed tax id and audits", async () => {
    const h = await companyHarness()
    const created = await createCompany(h.ctx, {
      name: " Example Co ",
      taxId: "1111111114",
      taxIdType: "tr",
      paymentTermsDays: 30,
    })
    expect(created.publicId).toMatch(/^com_/)
    expect(created.version).toBe(0)
    expect(await getCompany(h.ctx.platform, created.publicId)).toMatchObject({
      name: "Example Co",
      taxId: "1111111114",
      taxIdType: "TR",
      status: "pending",
      paymentTermsDays: 30,
    })
    expect(count(h.conn, "audit_log", "action = 'companies:create'")).toBe(1)
    await expect(
      createCompany(h.ctx, { name: "Bad", taxId: "123", taxIdType: "TR" }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })

  it("updates with an optimistic version and refuses a stale write", async () => {
    const h = await companyHarness()
    const created = await createCompany(h.ctx, { name: "First", status: "approved" })
    const updated = await updateCompany(h.ctx, {
      publicId: created.publicId,
      version: 0,
      patch: { name: "Second", paymentTermsDays: 15, status: "suspended" },
    })
    expect(updated.version).toBe(1)
    expect(await getCompany(h.ctx.platform, created.publicId)).toMatchObject({
      name: "Second",
      paymentTermsDays: 15,
      status: "suspended",
      version: 1,
    })
    await expect(
      updateCompany(h.ctx, {
        publicId: created.publicId,
        version: 0,
        patch: { name: "Stale" },
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" })
  })

  it("lists newest first with name/tax search, status filter and cursor", async () => {
    const h = await companyHarness()
    const first = await createCompany(h.ctx, {
      name: "Alpha",
      taxId: "1111111114",
      taxIdType: "TR",
    })
    const second = await createCompany(h.ctx, { name: "Beta", status: "approved" })
    const ids = async (input: Parameters<typeof listCompanies>[1]) =>
      (await listCompanies(h.ctx.platform, input)).items.map((item) => item.publicId)
    expect(await ids({})).toEqual([second.publicId, first.publicId])
    expect(await ids({ q: "alph" })).toEqual([first.publicId])
    expect(await ids({ q: "1111" })).toEqual([first.publicId])
    expect(await ids({ status: "approved" })).toEqual([second.publicId])
    const page = await listCompanies(h.ctx.platform, { limit: 1 })
    expect(page.items).toHaveLength(1)
    expect(page.nextCursor).not.toBeNull()
    const rest = await listCompanies(h.ctx.platform, { limit: 1, cursor: page.nextCursor ?? "" })
    expect(rest.items.map((item) => item.publicId)).toEqual([first.publicId])
  })

  it("adds, updates and removes memberships; duplicates and missing rows are typed", async () => {
    const h = await companyHarness()
    const company = await createCompany(h.ctx, { name: "Members" })
    const member = await addCompanyMember(h.ctx, {
      companyPublicId: company.publicId,
      customerPublicId: h.customers[0] as string,
      role: "buyer",
    })
    expect(member.publicId).toMatch(/^cmb_/)
    expect((await getCompany(h.ctx.platform, company.publicId))?.members).toMatchObject([
      { publicId: member.publicId, role: "buyer" },
    ])
    await expect(
      addCompanyMember(h.ctx, {
        companyPublicId: company.publicId,
        customerPublicId: h.customers[0] as string,
        role: "viewer",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" })

    expect(
      await updateCompanyMember(h.ctx, {
        companyPublicId: company.publicId,
        memberPublicId: member.publicId,
        role: "approver",
      }),
    ).toEqual({ changed: true })
    expect(
      await updateCompanyMember(h.ctx, {
        companyPublicId: company.publicId,
        memberPublicId: member.publicId,
        role: "approver",
      }),
    ).toEqual({ changed: false })

    expect(
      await removeCompanyMember(h.ctx, {
        companyPublicId: company.publicId,
        memberPublicId: member.publicId,
      }),
    ).toEqual({ changed: true })
    expect((await getCompany(h.ctx.platform, company.publicId))?.members).toEqual([])
    await expect(
      removeCompanyMember(h.ctx, {
        companyPublicId: company.publicId,
        memberPublicId: member.publicId,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
    expect(count(h.conn, "company_members", `created_at = ${NOW}`)).toBe(0)
  })
})
