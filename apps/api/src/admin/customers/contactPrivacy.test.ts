import { createAdminUser } from "@openmers/test-utils"
import { afterEach, expect, it } from "vitest"
import {
  admin,
  commerceHarness,
  guestPurchase,
  type Harness,
  NOW,
} from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function staff(h: Harness, code: string, permissions: string[]) {
  const login = { email: `${code}@staff.example.com`, password: "staff-password-123" }
  await createAdminUser(h.sqlite.write, { ...login, role: { code, permissions }, now: NOW })
  const c = h.client()
  expect((await c.call("admin/auth/login", login)).status).toBe(200)
  return c
}

it("masks customer e-mail and phone without customers:read_pii", async () => {
  const h = await commerceHarness(closers)
  const owner = await admin(h)
  await guestPurchase(h, 1, "alice@example.com")
  h.run("UPDATE customers SET first_name = 'Alice', phone = '+15550001234'")
  const limited = await staff(h, "limited", ["customers:read"])
  const full = await staff(h, "full", ["customers:read", "customers:read_pii"])

  const [row] = (await limited.call("admin/customers/list", {})).json.items
  expect(row).toMatchObject({ firstName: "Alice", email: "a***@example.com", phone: "******34" })
  const profile = await limited.call("admin/customers/get", { id: row.id })
  expect(profile.json.customer).toMatchObject({ email: "a***@example.com", phone: "******34" })
  for (const c of [owner, full]) {
    const seen = await c.call("admin/customers/get", { id: row.id })
    expect(seen.json.customer).toMatchObject({ email: "alice@example.com", phone: "+15550001234" })
  }

  const found = async (q: string) =>
    (await limited.call("admin/customers/list", { q })).json.items.length
  expect(await found("ali")).toBe(1)
  // A partial address or number must not confirm what the mask hides.
  expect(await found("alice@ex")).toBe(0)
  expect(await found("5550001")).toBe(0)
  // A caller who gives the whole address or number can still be looked up.
  expect(await found("Alice@example.com")).toBe(1)
  expect(await found("+1 (555) 000-1234")).toBe(1)
})
