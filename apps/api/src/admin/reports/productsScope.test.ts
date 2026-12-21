import { memoryStorage } from "@openmers/core"
import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { cookieOf, HOST, harness, NOW, pair, setupAndLogin } from "../products/__testing__/harness"
import { mainChannel } from "./__testing__/seed"

const email = { send: async () => ({ providerId: "p" }) }

describe("admin report exports under a products record policy", () => {
  it("refuses product-carrying kinds on queued and direct routes", async () => {
    const h = await harness({ notify: { email }, storage: memoryStorage() })
    await setupAndLogin(h)
    const main = mainChannel(h)
    const scoped = await createAdminUser(h.sqlite.write, {
      email: "scoped@example.com",
      password: "scoped-pass-123",
      role: {
        code: "scoped_reader",
        permissions: [
          "reports:read",
          "products:read",
          "stock:read",
          "customers:read",
          "customers:read_pii",
        ],
        channelId: main,
      },
      now: NOW,
    })
    h.sqlite.write
      .prepare(
        `INSERT INTO access_policies
           (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
         VALUES ('pol_products_scope', 'test', NULL, ?, 'products', ?, 1, ?, ?)`,
      )
      .run(scoped.id, JSON.stringify({ channel: main }), NOW, NOW)
    const login = await h.call("auth/login", {
      email: "scoped@example.com",
      password: "scoped-pass-123",
    })
    const cookie = pair(cookieOf(login))
    const reports = rpcTestClient(h.app, HOST, cookie).admin.reports
    for (const kind of ["products", "stock", "low_stock"] as const) {
      expect((await reports.export.$post({ json: { kind } })).status, kind).toBe(403)
      const direct = await h.app.request(
        `http://${HOST}/rpc/admin/reports/export/download?kind=${kind}`,
        { headers: { cookie } },
      )
      expect(direct.status, kind).toBe(403)
    }
    expect((await reports.export.$post({ json: { kind: "customers" } })).status).toBe(200)
  })
})
