import { memoryStorage } from "@openmers/core"
import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { cookieOf, HOST, harness, NOW, pair, setupAndLogin } from "../products/__testing__/harness"
import { addCustomer, addReportOrder } from "./__testing__/reportSeed"
import { body, mainChannel } from "./__testing__/seed"

const DAY = Date.UTC(2026, 0, 10, 12)
const RANGE = { from: "2026-01-10", to: "2026-01-10" }
const email = { send: async () => ({ providerId: "p" }) }

type Totals = { currencies: { items: { orderCount: number; total: number }[] }[] }

/** An admin bound to the orders assigned to them, with two paid orders of which one is theirs. */
async function scopedReports() {
  const h = await harness({ notify: { email }, storage: memoryStorage() })
  await setupAndLogin(h)
  const main = mainChannel(h)
  const scoped = await createAdminUser(h.sqlite.write, {
    email: "scoped@example.com",
    password: "scoped-pass-123",
    role: {
      code: "scoped_reader",
      permissions: ["reports:read", "orders:read", "customers:read", "customers:read_pii"],
      channelId: main,
    },
    now: NOW,
  })
  h.sqlite.write
    .prepare(
      `INSERT INTO access_policies
         (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
       VALUES ('pol_orders_scope', 'test', NULL, ?, 'orders', ?, 1, ?, ?)`,
    )
    .run(scoped.id, JSON.stringify({ assigned_to: scoped.id }), NOW, NOW)
  const methodId = Number(
    h.sqlite.write
      .prepare(
        `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
         VALUES ('card', 'Card', 0, 'fake', ?, ?)`,
      )
      .run(NOW, NOW).lastInsertRowid,
  )
  const customer = addCustomer(h, "cus_a", "a@example.com")
  for (const [publicId, amount, assigned] of [
    ["ord_mine", 1000, scoped.id],
    ["ord_other", 2500, null],
  ] as const) {
    addReportOrder(h, {
      publicId,
      channelId: main,
      customerId: customer,
      totalGross: amount,
      placedAt: DAY,
    })
    h.sqlite.write
      .prepare("UPDATE orders SET assigned_admin_id = ? WHERE public_id = ?")
      .run(assigned, publicId)
    h.sqlite.write
      .prepare(
        `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
           created_at, updated_at)
         VALUES (?, (SELECT id FROM orders WHERE public_id = ?), ?, ?, 'USD', 'settled', ?, ?)`,
      )
      .run(`pay_${publicId}`, publicId, methodId, amount, NOW, NOW)
  }
  const login = await h.call("auth/login", {
    email: "scoped@example.com",
    password: "scoped-pass-123",
  })
  return rpcTestClient(h.app, HOST, pair(cookieOf(login))).admin.reports
}

describe("admin reports under an orders record policy", () => {
  it("counts only in-scope orders in order-derived totals", async () => {
    const reports = await scopedReports()
    const methods = await body<Totals>(await reports.paymentMethods.$post({ json: RANGE }))
    expect(methods.currencies[0]?.items).toEqual([
      expect.objectContaining({ orderCount: 1, total: 1000 }),
    ])
    const top = await body<Totals>(
      await reports.topCustomers.$post({ json: { ...RANGE, limit: 10 } }),
    )
    expect(top.currencies[0]?.items).toEqual([
      expect.objectContaining({ orderCount: 1, total: 1000 }),
    ])
    const returning = await body<{ currencies: { newOrders: number; newTotal: number }[] }>(
      await reports.newReturning.$post({ json: RANGE }),
    )
    expect(returning.currencies[0]).toMatchObject({ newOrders: 1, newTotal: 1000 })
  })

  it("refuses pre-aggregated totals and order exports", async () => {
    const reports = await scopedReports()
    expect((await reports.overview.$post({ json: RANGE })).status).toBe(403)
    expect((await reports.topProducts.$post({ json: { ...RANGE, limit: 10 } })).status).toBe(403)
    for (const kind of ["orders", "order_lines", "top_customers"] as const) {
      const res = await reports.export.$post({ json: { kind, ...RANGE } })
      expect(res.status, kind).toBe(403)
    }
    expect((await reports.export.$post({ json: { kind: "customers" } })).status).toBe(200)
  })
})
