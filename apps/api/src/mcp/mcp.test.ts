import { afterEach, describe, expect, it } from "vitest"
import { closeAll, HOST, harness, type Json, settle } from "../admin/agent/__testing__/harness"
import { fakeProvider } from "../features/agent/__testing__/fakeProvider"

afterEach(closeAll)

const CURRENT = "2026-07-28"

async function shop(permissions: string[], turns: Parameters<typeof fakeProvider>[0] | null = []) {
  const fake = turns ? fakeProvider(turns) : null
  const h = await harness(fake ? { provider: fake.provider, effort: "high" } : undefined)
  const { body } = await h.call("apiKeys/create", { name: "Laptop", permissions })
  const post = async (payload: unknown, headers: Record<string, string> = {}) => {
    const res = await h.app.request(`http://${HOST}/api/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${body.key}`,
        ...headers,
      },
      body: JSON.stringify(payload),
    })
    const text = await res.text()
    return {
      status: res.status,
      headers: res.headers,
      body: (text ? JSON.parse(text) : null) as Json,
    }
  }
  const older = async (method: string, params: object = {}) =>
    (await post({ jsonrpc: "2.0", id: 1, method, params })).body
  const current = (method: string, params: object = {}, headers: Record<string, string> = {}) => {
    const name = (params as { name?: string }).name
    return post(
      {
        jsonrpc: "2.0",
        id: 1,
        method,
        params: { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": CURRENT } },
      },
      {
        "mcp-protocol-version": CURRENT,
        "mcp-method": method,
        ...(name ? { "mcp-name": name } : {}),
        ...headers,
      },
    )
  }
  const run = async (name: string, args: object = {}) => {
    const { result } = await older("tools/call", { name, arguments: args })
    return { isError: result.isError, ...JSON.parse(result.content[0].text) }
  }
  return { ...h, post, older, current, run, requests: fake?.requests ?? [] }
}

const newProduct = {
  translations: [{ lang: "en", name: "Mug", slug: "mug" }],
  variants: [{ sku: "M-1", taxCategoryCode: "standard" }],
}

describe("the shop as an MCP server", () => {
  it("serves the current protocol without a handshake", async () => {
    const h = await shop(["products:read"])
    const found = await h.current("server/discover")
    expect(found.status).toBe(200)
    expect(found.body.result).toMatchObject({
      resultType: "complete",
      capabilities: { tools: {} },
      cacheScope: "private",
    })
    expect(found.body.result.supportedVersions).toContain(CURRENT)
    const listed = await h.current("tools/call", { name: "products_list", arguments: {} })
    expect(listed.body.result).toMatchObject({ resultType: "complete", isError: false })
    expect((await h.current("prompts/list")).status).toBe(404)
  })

  it("refuses headers that do not match the body, and versions it does not know", async () => {
    const h = await shop(["products:read"])
    const wrong = await h.current("tools/call", { name: "products_list" }, { "mcp-name": "other" })
    expect([wrong.status, wrong.body.error.code]).toEqual([400, -32020])
    const future = await h.post(
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      { "mcp-protocol-version": "2099-01-01" },
    )
    expect([future.status, future.body.error.code]).toEqual([400, -32022])
  })

  it("answers clients that still open with initialize", async () => {
    const h = await shop(["products:read"])
    const { result } = await h.older("initialize", { protocolVersion: "2025-06-18" })
    expect(result).toMatchObject({
      protocolVersion: "2025-06-18",
      serverInfo: { name: "openmers" },
    })
    expect(result.resultType).toBeUndefined()
    const note = await h.post({ jsonrpc: "2.0", method: "notifications/initialized" })
    expect([note.status, note.body]).toEqual([202, null])
  })

  it("lets nobody in without a key, from a foreign page or with GET", async () => {
    const h = await shop(["products:read"])
    const ask = { jsonrpc: "2.0", id: 1, method: "tools/list" }
    const none = await h.post(ask, { authorization: "", cookie: h.cookie() })
    expect([none.status, none.headers.get("www-authenticate")]).toEqual([401, "Bearer"])
    expect((await h.post(ask, { origin: "https://evil.example" })).status).toBe(403)
    expect((await h.app.request(`http://${HOST}/api/mcp`)).status).toBe(405)
    expect((await h.post([ask])).status).toBe(400)
  })

  it("shows and runs only what the key may do", async () => {
    const h = await shop(["products:read", "settings:read"])
    const { tools } = (await h.older("tools/list")).result
    const names = tools.map((tool: Json) => tool.name)
    expect(names).toContain("products_list")
    expect(names).toContain("approval_status")
    for (const hidden of ["products_create", "orders_list", "storeApps_list", "web_get"]) {
      expect(names).not.toContain(hidden)
    }
    for (const tool of tools) expect(tool.inputSchema.type).toBe("object")
    const refused = await h.older("tools/call", { name: "products_create", arguments: newProduct })
    expect(refused.error.code).toBe(-32602)
  })

  it("saves new products as drafts and records the key as the author", async () => {
    const h = await shop(["products:read", "products:write"])
    const made = await h.run("products_create", { ...newProduct, status: "active" })
    expect(made.isError).toBe(false)
    const row = h.sqlite.write.prepare("SELECT status FROM products").get()
    expect(row).toEqual({ status: "draft" })
    const audit = h.sqlite.write
      .prepare("SELECT actor_type FROM audit_log WHERE entity_type = 'product'")
      .get()
    expect(audit).toEqual({ actor_type: "apiKey" })
  })
})

describe("risky calls from an outside agent", () => {
  const permissions = ["products:read", "products:write", "products:delete"]

  async function asked() {
    const h = await shop(permissions)
    const { data } = await h.run("products_create", newProduct)
    const args = { publicId: data.publicId, version: data.version }
    const parked = (await h.run("products_delete", args)).data
    const count = () =>
      h.sqlite.write.prepare("SELECT COUNT(*) FROM products WHERE deleted_at IS NULL").pluck().get()
    const decide = async (decision: "approve" | "reject") => {
      const view = await settle(h.call, parked.approvalId)
      expect(view.session.title).toBe("Laptop: products_delete")
      expect(view.toolCalls[0].subject).toBe("Mug")
      const { callId } = view.toolCalls[0]
      return h.call("agent/approve", { sessionId: parked.approvalId, callId, decision })
    }
    const status = async () => (await h.run("approval_status", parked)).data.status
    return { ...h, parked, count, decide, status }
  }

  it("waits for the admin, runs once approved and does not wake our own agent", async () => {
    const h = await asked()
    expect(h.parked.status).toBe("pending_approval")
    expect([h.count(), await h.status()]).toEqual([1, "pending_approval"])
    expect((await h.decide("approve")).status).toBe(200)
    expect([h.count(), await h.status()]).toEqual([0, "done"])
    expect((await settle(h.call, h.parked.approvalId)).session.status).toBe("idle")
    expect(h.requests).toHaveLength(0)
  })

  it("does nothing when the admin says no", async () => {
    const h = await asked()
    await h.decide("reject")
    expect([h.count(), await h.status()]).toEqual([1, "rejected"])
    expect(h.requests).toHaveLength(0)
  })

  it("refuses them while the shop has no agent chat, and unknown approvals", async () => {
    const h = await shop(permissions, null)
    const refused = await h.run("products_delete", { publicId: "prd_x", version: 0 })
    expect([refused.isError, refused.error.code]).toEqual([true, "FORBIDDEN"])
    expect((await h.run("approval_status", { approvalId: "ags_x" })).error.code).toBe("NOT_FOUND")
  })

  it("names the customer a card is about", async () => {
    const h = await shop(["customers:read", "customers:write"])
    const person = { email: "ada@example.com", firstName: "Ada", lastName: "Lovelace" }
    const { data } = await h.run("customers_create", person)
    const gift = { customerId: data.publicId ?? data.id, amount: 500, reason: "Sorry" }
    const parked = (await h.run("customers_credit_adjust", gift)).data
    const [call] = (await settle(h.call, parked.approvalId)).toolCalls
    expect(call).toMatchObject({ subject: "Ada Lovelace", risk: "money" })
  })
})
