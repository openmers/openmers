import { describe, expect, it } from "vitest"
import { guestPurchase } from "../../shop/checkout/testHarness"
import { count, withAdmin } from "./anonymize.testUtils"

type Contact = {
  version: number
  marketing: { granted: boolean; source: string } | null
  addresses: { id: string; city: string; isDefaultShipping: boolean; isDefaultBilling: boolean }[]
}

async function setup() {
  const { h, owner } = await withAdmin()
  await guestPurchase(h, 1, "typo@example.com")
  const id = h.one<string>(
    "SELECT public_id FROM customers WHERE email_normalized = 'typo@example.com'",
  )
  const read = async () => (await owner.call("admin/customers/contact", { id })).json as Contact
  const { version } = await read()
  return { h, owner, id, read, version }
}

const berlin = { addressLine1: "Main St 1", city: "Berlin", country: "DE", phone: "030 1234567" }

describe("admin customer corrections", () => {
  it("changes name, phone and e-mail, and refuses a stale version", async () => {
    const { h, owner, id, read, version } = await setup()
    const saved = await owner.call("admin/customers/update", {
      id,
      version,
      firstName: " Ada ",
      lastName: "",
      phone: "+4930123456",
      email: "Right@Example.com",
    })
    expect(saved.json).toEqual({ ok: true, version: version + 1 })
    expect(await read()).toMatchObject({
      firstName: "Ada",
      lastName: null,
      phone: "+4930123456",
      email: "Right@Example.com",
      hasAccount: false,
    })
    expect(
      count(h, "SELECT count(*) FROM customers WHERE email_normalized = ?", "right@example.com"),
    ).toBe(1)

    expect(count(h, "SELECT count(*) FROM audit_log WHERE action = 'customers:update'")).toBe(1)

    const stale = await owner.call("admin/customers/update", { id, version, firstName: "Eve" })
    expect(stale.status).toBe(409)
  })

  it("refuses an e-mail in use, and any new e-mail for a customer with an account", async () => {
    const { h, owner, id, version } = await setup()
    await guestPurchase(h, 1, "taken@example.com")
    const taken = await owner.call("admin/customers/update", {
      id,
      version,
      email: "taken@example.com",
    })
    expect(taken.status).toBe(409)

    const user = h.run(
      "INSERT INTO users (name, email, created_at, updated_at) VALUES ('T', 'typo@example.com', 0, 0)",
    )
    h.run("UPDATE customers SET user_id = ? WHERE public_id = ?", user, id)
    const own = await owner.call("admin/customers/update", {
      id,
      version,
      email: "new@example.com",
    })
    expect(own.status).toBe(400)
    const name = await owner.call("admin/customers/update", { id, version, firstName: "Ada" })
    expect(name.status).toBe(200)
  })

  it("adds, corrects and deletes an address, keeping one default of each kind", async () => {
    const { h, owner, id, read, version } = await setup()
    const added = await owner.call("admin/customers/saveAddress", {
      id,
      version,
      address: berlin,
      defaultShipping: true,
    })
    expect(added.status).toBe(200)
    const { addressId } = added.json as { addressId: string }
    expect((await read()).addresses).toMatchObject([
      { id: addressId, phone: "+49301234567", isDefaultShipping: true, isDefaultBilling: false },
    ])

    const fixed = await owner.call("admin/customers/saveAddress", {
      id,
      version: version + 1,
      addressId,
      address: { ...berlin, city: "Hamburg" },
      defaultBilling: true,
    })
    const now = await read()
    expect(fixed.json).toMatchObject({ version: now.version })
    expect(now.addresses).toMatchObject([
      { city: "Hamburg", isDefaultShipping: true, isDefaultBilling: true },
    ])

    const gone = await owner.call("admin/customers/deleteAddress", {
      id,
      version: now.version,
      addressId,
    })
    expect(gone.status).toBe(200)
    expect((await read()).addresses).toEqual([])
    expect(count(h, "SELECT count(*) FROM audit_log WHERE action LIKE 'customers:%_address'")).toBe(
      3,
    )
  })

  it("records marketing consent once, with the reason as proof", async () => {
    const { h, owner, id, read } = await setup()
    const agree = { id, granted: true, reason: "signed the form in the store" }
    expect((await owner.call("admin/customers/setMarketing", agree)).json).toMatchObject({
      changed: true,
    })
    expect((await owner.call("admin/customers/setMarketing", agree)).json).toMatchObject({
      changed: false,
    })
    expect((await read()).marketing).toMatchObject({ granted: true, source: "admin" })
    expect(count(h, "SELECT count(*) FROM consents WHERE reason = ?", agree.reason)).toBe(1)
  })

  it("leaves an erased customer alone and hides contacts without the permission", async () => {
    const { h, owner, id, version } = await setup()
    h.run("UPDATE customers SET state = 'anonymized' WHERE public_id = ?", id)
    const erased = await owner.call("admin/customers/update", { id, version, firstName: "Ada" })
    expect(erased.status).toBe(409)

    const { h: other, restricted } = await withAdmin(["customers:read", "customers:write"])
    if (!restricted) throw new Error("restricted admin missing")
    const client = other.client()
    await client.call("admin/auth/login", restricted)
    expect((await client.call("admin/customers/contact", { id })).status).toBe(403)
  })

  it("lists the orders of one customer", async () => {
    const { h, owner, id } = await setup()
    await guestPurchase(h, 1, "someone@example.com")
    const all = (await owner.call("admin/orders/list", {})).json as { items: unknown[] }
    const own = (await owner.call("admin/orders/list", { customer: id })).json as {
      items: unknown[]
    }
    expect([all.items.length, own.items.length]).toEqual([2, 1])
  })
})
