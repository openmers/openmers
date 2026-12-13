import { afterEach, describe, expect, it } from "vitest"
import { closeAll } from "../agent/__testing__/harness"
import { NOW } from "../products/__testing__/harness"
import { addReportOrder } from "../reports/__testing__/reportSeed"
import { crmSetup } from "./__testing__/crm"

afterEach(closeAll)

const HOUR = 3_600_000
const DAY = Date.UTC(2026, 0, 10, 12)

/** CRM admin under an `assigned_to` customers policy; one customer inside it, one outside. */
async function setup() {
  const t = await crmSetup(["orders:read", "reports:read"])
  const run = (sql: string, ...args: unknown[]) =>
    Number(t.h.sqlite.write.prepare(sql).run(...args).lastInsertRowid)
  run(
    `INSERT INTO access_policies
       (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
     VALUES ('pol_customer_scope', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
    t.crmId,
    JSON.stringify({ assigned_to: t.crmId }),
    NOW,
    NOW,
  )
  const mine = t.customer("cus_mine", [t.wholesale], t.crmId)
  const other = t.customer("cus_other", [t.wholesale])
  return { ...t, run, mine, other }
}

describe("customers record policy on routes of other resources", () => {
  it("leaves abandoned carts of customers outside the policy out", async () => {
    const { h, run, crmCall, wholesale, mine, other } = await setup()
    const tax = h.sqlite.write.prepare("SELECT id FROM tax_categories").pluck().get() as number
    const product = run(
      "INSERT INTO products (public_id, status, created_at, updated_at) VALUES ('prod_1', 'active', ?, ?)",
      NOW,
      NOW,
    )
    const variant = run(
      `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at, updated_at)
       VALUES ('var_1', ?, 'MUG-1', ?, ?, ?)`,
      product,
      tax,
      NOW,
      NOW,
    )
    for (const [cartId, owner] of [
      ["cart_mine", mine],
      ["cart_other", other],
      ["cart_guest", null],
    ] as const) {
      const cart = run(
        `INSERT INTO carts (public_id, channel_id, customer_id, currency, expires_at, created_at, updated_at)
         VALUES (?, ?, ?, 'EUR', ?, ?, ?)`,
        cartId,
        wholesale,
        owner,
        NOW + 24 * HOUR,
        NOW,
        NOW - 25 * HOUR,
      )
      run(
        `INSERT INTO cart_lines (cart_id, variant_id, quantity, line_key, created_at, updated_at)
         VALUES (?, ?, 1, '', ?, ?)`,
        cart,
        variant,
        NOW,
        NOW,
      )
    }
    const res = await crmCall("carts/abandonedList", {})
    expect(res.status).toBe(200)
    const ids = (res.body.items as { cartId: string }[]).map((c) => c.cartId).sort()
    expect(ids).toEqual(["cart_guest", "cart_mine"])
  })

  it("limits order e-mail search and top customers to the policy", async () => {
    const { h, crmCall, wholesale, mine, other } = await setup()
    for (const [publicId, customerId] of [
      ["ord_mine", mine],
      ["ord_other", other],
    ] as const) {
      addReportOrder(h, {
        publicId,
        channelId: wholesale,
        customerId,
        totalGross: 1000,
        placedAt: DAY,
      })
    }
    const search = await crmCall("orders/list", { q: "cus_" })
    expect((search.body.items as { id: string }[]).map((o) => o.id)).toEqual(["ord_mine"])
    expect((await crmCall("orders/list", {})).body.items).toHaveLength(2)

    const top = await crmCall("reports/topCustomers", {
      from: "2026-01-10",
      to: "2026-01-10",
      limit: 10,
    })
    const items = (top.body.currencies as { items: { customerPublicId: string }[] }[]).flatMap(
      (c) => c.items.map((i) => i.customerPublicId),
    )
    expect(items).toEqual(["cus_mine"])
  })

  it("refuses exports that carry customer data", async () => {
    const { crmCall } = await setup()
    for (const kind of ["customers", "orders", "top_customers"]) {
      expect((await crmCall("reports/export", { kind })).status, kind).toBe(403)
    }
  })
})
