import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, type Harness, signedIn } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const LIST = "shop/account/company/approvals/list"
const DECIDE = "shop/account/company/approvals/decide"
const RESUME = "shop/account/company/approvals/resume"
type Client = Awaited<ReturnType<typeof signedIn>>

async function member(h: Harness, companyId: number, email: string, role: string) {
  const client = await signedIn(h, email)
  h.run(
    `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
     VALUES (?, ?, (SELECT id FROM customers WHERE email = ?), ?, 1, 1)`,
    `cmb_${role}`,
    companyId,
    email,
    role,
  )
  return client
}

/** A company whose buyers need an approval from 15.00 up; one piece costs less than that, two more. */
async function setup(from = 1_500) {
  const h = await commerceHarness(closers)
  const companyId = h.run(
    `INSERT INTO companies (public_id, name, status, approval_from, approval_currency, version,
       created_at, updated_at) VALUES ('com_1', 'Acme', 'approved', ?, 'USD', 0, 1, 1)`,
    from,
  )
  const buyer = await member(h, companyId, "buyer@example.com", "buyer")
  const approver = await member(h, companyId, "boss@example.com", "approver")
  const add = (quantity: number) =>
    buyer.call("shop/cart/addLine", { variant: h.variant, quantity })
  let key = 0
  const place = (client: Client = buyer) =>
    client.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod" },
      { "idempotency-key": `approval-key-${++key}` },
    )
  const waiting = async (client: Client) => (await client.call(LIST, {})).json.items
  return { h, companyId, buyer, approver, add, place, waiting }
}

describe("orders that need the company's approval", () => {
  it("lets a small order through and stops one from the limit on", async () => {
    const { h, buyer, add, place } = await setup()
    await add(1)
    const one = (await buyer.call("shop/checkout/cart", {})).json
    expect(one.cart.totals.gross).toBeLessThan(1_500)
    expect(one.approval).toBe("none")
    await add(1)
    expect((await buyer.call("shop/checkout/cart", {})).json.approval).toBe("needed")
    const refused = await place()
    expect(refused.status).toBe(403)
    expect(refused.json.code).toBe("APPROVAL_REQUIRED")
    expect(h.one<number>("SELECT count(*) FROM checkout_reservations")).toBe(0)
  })

  it("is asked for, approved by the approver only, and then placed by the buyer", async () => {
    const { h, companyId, buyer, approver, add, place, waiting } = await setup()
    const viewer = await member(h, companyId, "viewer@example.com", "viewer")
    await add(2)
    expect((await buyer.call("shop/checkout/requestApproval", { note: "Soon" })).status).toBe(200)
    expect((await buyer.call("shop/cart/get", {})).json.cart).toBeNull()

    const [asked] = await waiting(approver)
    expect(asked).toMatchObject({
      status: "waiting",
      note: "Soon",
      own: false,
      canDecide: true,
      buyer: { email: "buyer@example.com" },
      lines: [{ quantity: 2 }],
    })
    expect(await waiting(viewer)).toEqual([])
    const answer = { id: asked.id, version: asked.version, approve: true }
    for (const other of [buyer, viewer]) {
      expect((await other.call(DECIDE, answer)).status).toBe(409)
    }
    expect((await approver.call(RESUME, { id: asked.id })).status).toBe(404)
    expect((await approver.call(DECIDE, answer)).status).toBe(200)
    expect((await approver.call(DECIDE, answer)).status).toBe(409)
    expect(await waiting(approver)).toEqual([])

    expect(await waiting(buyer)).toMatchObject([{ status: "approved", own: true }])
    expect((await buyer.call(RESUME, { id: asked.id })).status).toBe(200)
    expect((await buyer.call("shop/checkout/cart", {})).json.approval).toBe("approved")
    expect((await place()).json.next).toMatchObject({ kind: "placed" })
    expect(h.one<number>("SELECT company_id FROM orders")).toBe(companyId)
    const events = h.one<string>(
      "SELECT group_concat(event) FROM outbox WHERE event LIKE 'company.approval%'",
    )
    expect(events).toBe("company.approval_requested,company.approval_decided")
  })

  it("asks again when the approved order was changed or became dearer", async () => {
    const { h, buyer, approver, add, place, waiting } = await setup()
    await add(2)
    await buyer.call("shop/checkout/requestApproval", {})
    const [{ id, version }] = await waiting(approver)
    await approver.call(DECIDE, { id, version, approve: true })
    await buyer.call(RESUME, { id })
    h.run("UPDATE prices SET amount = amount + 1")
    expect((await place()).json.code).toBe("APPROVAL_REQUIRED")
    h.run("UPDATE prices SET amount = amount - 1")
    await add(1)
    expect((await place()).json.code).toBe("APPROVAL_REQUIRED")
    expect((await buyer.call("shop/checkout/requestApproval", {})).status).toBe(200)
  })

  it("gives a refused order back to the buyer with the reason, still unapproved", async () => {
    const { buyer, approver, add, place, waiting } = await setup(0)
    await add(1)
    await buyer.call("shop/checkout/requestApproval", {})
    const [{ id, version }] = await waiting(approver)
    await approver.call(DECIDE, { id, version, approve: false, reason: "Too much" })
    expect(await waiting(buyer)).toMatchObject([{ status: "rejected", reason: "Too much" }])
    await buyer.call(RESUME, { id })
    expect((await place()).json.code).toBe("APPROVAL_REQUIRED")
  })

  it("does not ask a member who may approve, and asks about another currency", async () => {
    const { h, companyId, add, place } = await setup(0)
    const admin = await member(h, companyId, "admin@example.com", "admin")
    await admin.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    expect((await place(admin)).json.next).toMatchObject({ kind: "placed" })
    h.run("UPDATE companies SET approval_from = 999999999, approval_currency = 'EUR'")
    await add(1)
    expect((await place()).json.code).toBe("APPROVAL_REQUIRED")
  })
})
