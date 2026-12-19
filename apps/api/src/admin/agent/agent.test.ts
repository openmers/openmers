import { afterEach, describe, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import { addAdmin, closeAll, harness, type Json, settle } from "./__testing__/harness"

afterEach(closeAll)

describe("admin agent endpoints", () => {
  it("reports not configured without an LLM endpoint and refuses to send", async () => {
    const { call } = await harness()
    expect((await call("agent/status")).body).toEqual({ configured: false, models: [] })
    const { body } = await call("agent/sessions/create", {})
    expect((await call("agent/send", { sessionId: body.id, text: "hi" })).status).toBe(409)
  })

  it("runs a read tool through the real procedure; a second send while running is rejected", async () => {
    let open = () => {}
    const gate = new Promise<void>((resolve) => {
      open = resolve
    })
    const { provider } = fakeProvider(
      [
        { reasoning: "look", calls: [["products_list", '{"limit":5}']] },
        { text: "No products yet." },
      ],
      gate,
    )
    const { call } = await harness({ provider, effort: "high" })
    expect((await call("agent/status")).body).toEqual({
      configured: true,
      models: ["fake-model"],
      defaultModel: "fake-model",
    })

    const { body: created } = await call("agent/sessions/create", { title: "Stock" })
    const id = created.id as string
    expect(id).toMatch(/^ags_/)
    expect((await call("agent/send", { sessionId: id, text: "what sells?" })).status).toBe(200)
    expect((await call("agent/send", { sessionId: id, text: "again" })).status).toBe(409)

    open()
    const view = await settle(call, id)
    expect(view.session.status).toBe("idle")
    expect(view.messages.map((m: Json) => [m.role, m.text, m.reasoning])).toEqual([
      ["user", "what sells?", null],
      ["assistant", null, "look"],
      ["assistant", "No products yet.", null],
    ])
    expect(view.toolCalls).toMatchObject([
      { name: "products_list", status: "done", resultSummary: "0 rows" },
    ])
    expect((await call("agent/sessions/list")).body.items).toHaveLength(1)
    expect((await call("agent/sessions/get", { id: "ags_missing" })).status).toBe(404)
    const oversized = `ags_${"x".repeat(61)}`
    expect((await call("agent/sessions/get", { id: oversized })).status).toBe(400)
    expect((await call("agent/send", { sessionId: oversized, text: "hi" })).status).toBe(400)
  })

  it("lists selectable models, rejects an unknown one and passes the chosen model to the provider", async () => {
    const { provider, requests } = fakeProvider([{ text: "ok" }])
    const h = await harness({
      provider,
      effort: "high",
      models: ["fake-model", "alt-model"],
      defaultModel: "fake-model",
    })
    expect((await h.call("agent/status")).body).toEqual({
      configured: true,
      models: ["fake-model", "alt-model"],
      defaultModel: "fake-model",
    })
    expect((await h.call("agent/sessions/create", { model: "nope" })).status).toBe(400)
    expect((await h.call("agent/sessions/create", { model: "alt-model" })).status).toBe(200)
    const { body: created } = await h.call("agent/sessions/create", { model: "alt-model" })
    const id = created.id as string
    expect((await h.call("agent/send", { sessionId: id, text: "hi", model: "nope" })).status).toBe(
      400,
    )
    expect(
      (await h.call("agent/send", { sessionId: id, text: "hi", model: "alt-model" })).status,
    ).toBe(200)
    const view = await settle(h.call, id)
    expect(view.session.model).toBe("alt-model")
    expect(requests.map((r) => r.model)).toEqual(["alt-model"])
  })

  it("a user without products:write gets a FORBIDDEN tool result and no product row", async () => {
    const { provider } = fakeProvider([
      {
        calls: [
          [
            "products_create",
            JSON.stringify({
              translations: [{ lang: "en", name: "Injected", slug: "injected" }],
              variants: [{ sku: "I-1", taxCategoryCode: "standard" }],
            }),
          ],
        ],
      },
      { text: "You lack permission." },
    ])
    const h = await harness({ provider, effort: "high" })
    await addAdmin(h.sqlite, {
      code: "limited",
      email: "limited@example.com",
      password: "limited-1",
      permissions: ["agent:use"],
    })
    expect(
      (await h.call("auth/login", { email: "limited@example.com", password: "limited-1" })).status,
    ).toBe(200)
    const { body: created } = await h.call("agent/sessions/create", {})
    expect(
      (await h.call("agent/send", { sessionId: created.id, text: "add a product" })).status,
    ).toBe(200)

    const view = await settle(h.call, created.id)
    expect(view.toolCalls).toMatchObject([
      { name: "products_create", status: "failed", resultSummary: "error: FORBIDDEN" },
    ])
    const count = h.sqlite.write.prepare("SELECT COUNT(*) AS n FROM products").get() as {
      n: number
    }
    expect(count.n).toBe(0)
  })
  it("refuses publishing without agent:publish, allows a draft write, allows publishing with it", async () => {
    const pageInput = { translations: [{ lang: "en", title: "About" }] }
    const { provider: deniedProvider } = fakeProvider([
      { calls: [["pages_create", JSON.stringify({ ...pageInput, status: "published" })]] },
      { calls: [["pages_create", JSON.stringify(pageInput)]] },
      { text: "Saved as draft." },
    ])
    const h = await harness({ provider: deniedProvider, effort: "high" })
    await addAdmin(h.sqlite, {
      code: "editor",
      email: "editor@example.com",
      password: "editor-1",
      permissions: ["agent:use", "pages:write"],
    })
    expect(
      (await h.call("auth/login", { email: "editor@example.com", password: "editor-1" })).status,
    ).toBe(200)
    const { body: draftSession } = await h.call("agent/sessions/create", {})
    await h.call("agent/send", { sessionId: draftSession.id, text: "create about page" })
    const deniedView = await settle(h.call, draftSession.id)
    expect(deniedView.toolCalls).toMatchObject([
      { name: "pages_create", status: "failed", resultSummary: "error: FORBIDDEN" },
      { name: "pages_create", status: "done" },
    ])
    const statuses = h.sqlite.write.prepare("SELECT status FROM pages ORDER BY id").pluck().all()
    expect(statuses).toEqual(["draft"])

    const { provider: allowedProvider } = fakeProvider([
      { calls: [["pages_create", JSON.stringify({ ...pageInput, status: "published" })]] },
      { text: "Published." },
    ])
    const h2 = await harness({ provider: allowedProvider, effort: "high" })
    await addAdmin(h2.sqlite, {
      code: "publisher",
      email: "publisher@example.com",
      password: "publisher-1",
      permissions: ["agent:use", "agent:publish", "pages:write"],
    })
    expect(
      (
        await h2.call("auth/login", {
          email: "publisher@example.com",
          password: "publisher-1",
        })
      ).status,
    ).toBe(200)
    const { body: publishSession } = await h2.call("agent/sessions/create", {})
    await h2.call("agent/send", { sessionId: publishSession.id, text: "publish about page" })
    const allowedView = await settle(h2.call, publishSession.id)
    expect(allowedView.toolCalls).toMatchObject([{ name: "pages_create", status: "done" }])
    const status = h2.sqlite.write.prepare("SELECT status FROM pages").pluck().get()
    expect(status).toBe("published")
  })
})
