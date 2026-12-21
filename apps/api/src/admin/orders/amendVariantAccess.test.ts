import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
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

const versionOf = (h: Harness, orderId: string) =>
  h.one<number>("SELECT updated_at FROM orders WHERE public_id = ?", orderId)

/** An orders admin whose products policy matches no product (a channel nothing is linked to). */
async function productRestrictedAdmin(h: Harness) {
  const restricted = await createAdminUser(h.sqlite.write, {
    email: "amend-scope@example.com",
    password: "scope-password-123",
    role: { code: "amend_scope", permissions: ["orders:read", "orders:write", "products:read"] },
    now: NOW,
  })
  h.run(
    `INSERT INTO access_policies
       (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
     VALUES ('pol_amend_scope01', 'test', NULL, ?, 'products', ?, 1, ?, ?)`,
    restricted.id,
    JSON.stringify({ channel: 999_999 }),
    NOW,
    NOW,
  )
  const c = h.client()
  await c.call("admin/auth/login", {
    email: "amend-scope@example.com",
    password: "scope-password-123",
  })
  return c
}

describe("amendment added variants", () => {
  it("refuses variants outside the admin's products policy on preview and apply", async () => {
    const h = await commerceHarness(closers)
    await admin(h)
    const { order } = await guestPurchase(h, 1)
    const c = await productRestrictedAdmin(h)
    const edits = [{ kind: "add", variantId: h.variant, quantity: 1 }]
    const preview = await c.call("admin/orders/amendPreview", { id: order.id, edits })
    expect(preview.status).toBe(404)
    const applied = await c.call("admin/orders/amend", {
      id: order.id,
      expectedVersion: versionOf(h, order.id),
      edits,
    })
    expect(applied.status).toBe(404)
    expect(h.one<number>("SELECT count(*) FROM order_lines")).toBe(1)
  })

  it("prices a sellable variant but blocks draft, archived and deleted products", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const { order } = await guestPurchase(h, 1)
    const edits = [{ kind: "add", variantId: h.variant, quantity: 1 }]
    const codes = async () => {
      const r = await a.call("admin/orders/amendPreview", { id: order.id, edits })
      expect(r.status).toBe(200)
      return r.json.blockers.map((b: { code: string }) => b.code)
    }
    expect(await codes()).not.toContain("UNKNOWN_VARIANT")
    for (const patch of ["status = 'draft'", "status = 'archived'", `deleted_at = ${NOW}`]) {
      h.run(`UPDATE products SET status = 'active', deleted_at = NULL`)
      h.run(`UPDATE products SET ${patch}`)
      expect(await codes()).toContain("UNKNOWN_VARIANT")
    }
  })
})
