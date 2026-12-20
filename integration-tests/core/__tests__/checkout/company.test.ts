import { addLine, createReservation, resolveOrderCompany } from "@openmers/core"
import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { NOW } from "../catalog/helpers"
import { count } from "../stock/helpers"
import { prepareCheckout, seedCheckout } from "./helpers"

let seq = 0

function addCustomer(conn: Database.Database): number {
  const n = ++seq
  return Number(
    conn
      .prepare(
        `INSERT INTO customers (public_id, email, email_normalized, source, state, created_at, updated_at)
         VALUES (?, ?, ?, 'admin', 'active', ?, ?)`,
      )
      .run(`cus_company_${n}`, `member-${n}@example.com`, `member-${n}@example.com`, NOW, NOW)
      .lastInsertRowid,
  )
}

function addCompany(conn: Database.Database, status: string): number {
  const n = ++seq
  return Number(
    conn
      .prepare(
        `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
         VALUES (?, ?, ?, 0, ?, ?)`,
      )
      .run(`com_company_${n}`, `Company ${n}`, status, NOW, NOW).lastInsertRowid,
  )
}

function addMember(conn: Database.Database, companyId: number, customerId: number, role: string) {
  const n = ++seq
  conn
    .prepare(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(`cmb_company_${n}`, companyId, customerId, role, NOW, NOW)
}

describeOnTargets("checkout company binding", (getDb) => {
  const setup = async () => {
    const s = await seedCheckout(getDb(), { a: 5, b: 5 })
    const ctx = { platform: s.p, now: NOW }
    const cart = async (customerId: number, quantity = 1) => {
      const publicId = s.cart()
      getDb()
        .prepare("UPDATE carts SET customer_id = ? WHERE public_id = ?")
        .run(customerId, publicId)
      await addLine(ctx, { cartPublicId: publicId, variantPublicId: s.variants.a, quantity })
      return publicId
    }
    const prepare = (cartPublicId: string) =>
      prepareCheckout(s.p, s.ctx.channel, cartPublicId, s.paymentMethodId)
    return { ...s, ctx, cart, prepare }
  }
  const reservations = () => count(getDb(), "checkout_reservations")

  it("an approved buyer order is bound to the company", async () => {
    const s = await setup()
    const customerId = addCustomer(getDb())
    const companyId = addCompany(getDb(), "approved")
    addMember(getDb(), companyId, customerId, "buyer")
    const cart = await s.cart(customerId)
    const input = await s.prepare(cart)
    const resolved = await resolveOrderCompany(s.p, customerId)
    expect(resolved).toBe(companyId)

    const { publicId } = await createReservation(s.ctx, { ...input, companyId: resolved })
    const snapshot = getDb()
      .prepare("SELECT snapshot FROM checkout_reservations WHERE public_id = ?")
      .pluck()
      .get(publicId) as string
    expect(JSON.parse(snapshot).companyId).toBe(companyId)
  })

  for (const sample of [
    { status: "pending", role: "buyer" },
    { status: "suspended", role: "buyer" },
    { status: "approved", role: "viewer" },
  ]) {
    it(`a ${sample.status} company with the ${sample.role} role is refused only when chosen`, async () => {
      const s = await setup()
      const customerId = addCustomer(getDb())
      const companyId = addCompany(getDb(), sample.status)
      addMember(getDb(), companyId, customerId, sample.role)
      const cart = await s.cart(customerId)
      const input = await s.prepare(cart)
      const publicId = getDb()
        .prepare("SELECT public_id FROM companies WHERE id = ?")
        .pluck()
        .get(companyId) as string
      const chosen = await resolveOrderCompany(s.p, customerId, publicId)
      expect(chosen).toBe(companyId)
      await expect(createReservation(s.ctx, { ...input, companyId: chosen })).rejects.toMatchObject(
        { code: "COMPANY_ORDER_NOT_ALLOWED" },
      )
      expect(reservations()).toBe(0)

      // without a choice the sole membership does not bind, so the personal order goes through
      const resolved = await resolveOrderCompany(s.p, customerId)
      expect(resolved).toBeNull()
      await createReservation(s.ctx, { ...input, companyId: resolved })
      expect(reservations()).toBe(1)
    })
  }

  it("a non-member gets no company; a member of several companies must choose", async () => {
    const s = await setup()
    const customerId = addCustomer(getDb())
    expect(await resolveOrderCompany(s.p, customerId)).toBeNull()
    const cart = await s.cart(customerId)
    const input = await s.prepare(cart)
    const resolved = await resolveOrderCompany(s.p, customerId)
    const { publicId } = await createReservation(s.ctx, { ...input, companyId: resolved })
    const snapshot = getDb()
      .prepare("SELECT snapshot FROM checkout_reservations WHERE public_id = ?")
      .pluck()
      .get(publicId) as string
    expect(JSON.parse(snapshot).companyId).toBeNull()

    addMember(getDb(), addCompany(getDb(), "approved"), customerId, "buyer")
    addMember(getDb(), addCompany(getDb(), "approved"), customerId, "buyer")
    await expect(resolveOrderCompany(s.p, customerId)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
  })

  it("a suspension after the check loses inside the atomic()", async () => {
    const s = await setup()
    const customerId = addCustomer(getDb())
    const companyId = addCompany(getDb(), "approved")
    addMember(getDb(), companyId, customerId, "buyer")
    const cart = await s.cart(customerId)
    const input = await s.prepare(cart)
    // pre-check reads approved, then the company is suspended before the conditional write
    const platform = {
      ...s.p,
      atomic: async (stmts: Parameters<typeof s.p.atomic>[0]) => {
        getDb().prepare("UPDATE companies SET status = 'suspended' WHERE id = ?").run(companyId)
        return s.p.atomic(stmts)
      },
    }
    await expect(
      createReservation({ platform, now: NOW }, { ...input, companyId }),
    ).rejects.toMatchObject({ code: "COMPANY_ORDER_NOT_ALLOWED" })
    expect(reservations()).toBe(0)
  })
})
