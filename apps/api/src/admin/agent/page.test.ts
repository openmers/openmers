import { afterEach, describe, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import { closeAll, harness, type Json, settle } from "./__testing__/harness"

afterEach(closeAll)

describe("agent page context", () => {
  it("appends the page marker once per distinct page and strips it from the transcript", async () => {
    const { provider, requests } = fakeProvider([{ text: "ok" }, { text: "ok" }, { text: "ok" }])
    const h = await harness({ provider, effort: "high" })
    const { body: created } = await h.call("agent/sessions/create", {})
    const id = created.id as string

    const page = { path: "/products/prod_1", title: "Product" }
    expect((await h.call("agent/send", { sessionId: id, text: "update this", page })).status).toBe(
      200,
    )
    let view = await settle(h.call, id)
    expect(view.messages[0]).toMatchObject({ role: "user", text: "update this" })
    expect(requests[0]?.messages.at(-1)).toMatchObject({
      role: "user",
      content: "update this\n\n[Admin page open: /products/prod_1]",
    })

    // Same page again: no second marker.
    expect((await h.call("agent/send", { sessionId: id, text: "thanks", page })).status).toBe(200)
    view = await settle(h.call, id)
    expect(requests[1]?.messages.at(-1)).toMatchObject({ role: "user", content: "thanks" })

    // A new page is reported again; control characters are stripped from the path.
    await h.call("agent/send", {
      sessionId: id,
      text: "rename it",
      page: { path: "/orders/ord_1\n", title: "Order" },
    })
    view = await settle(h.call, id)
    expect(requests[2]?.messages.at(-1)).toMatchObject({
      role: "user",
      content: "rename it\n\n[Admin page open: /orders/ord_1]",
    })
    expect((view.messages as Json[]).filter((m) => m.role === "user").map((m) => m.text)).toEqual([
      "update this",
      "thanks",
      "rename it",
    ])
  })

  it("rejects page paths that do not start with a slash", async () => {
    const { provider } = fakeProvider([{ text: "ok" }])
    const h = await harness({ provider, effort: "high" })
    const { body: created } = await h.call("agent/sessions/create", {})
    const res = await h.call("agent/send", {
      sessionId: created.id,
      text: "hi",
      page: { path: "products/prod_1" },
    })
    expect(res.status).toBe(400)
  })

  it("appends the picked element line every time and sanitizes it", async () => {
    const { provider, requests } = fakeProvider([{ text: "ok" }, { text: "ok" }])
    const h = await harness({ provider, effort: "high" })
    const { body: created } = await h.call("agent/sessions/create", {})
    const id = created.id as string
    const element = {
      selector: "#buy\n",
      text: "Add ] to cart\r\nnow\u0000",
      path: "/products/prod_1\n",
    }
    expect((await h.call("agent/send", { sessionId: id, text: "change it", element })).status).toBe(
      200,
    )
    let view = await settle(h.call, id)
    expect(view.messages[0]).toMatchObject({ role: "user", text: "change it" })
    expect(requests[0]?.messages.at(-1)).toMatchObject({
      role: "user",
      content:
        'change it\n\n[Store element selected: #buy text: "Add  to cartnow" on /products/prod_1]',
    })

    expect((await h.call("agent/send", { sessionId: id, text: "again", element })).status).toBe(200)
    view = await settle(h.call, id)
    expect(requests[1]?.messages.at(-1)).toMatchObject({
      role: "user",
      content:
        'again\n\n[Store element selected: #buy text: "Add  to cartnow" on /products/prod_1]',
    })
    expect((view.messages as Json[]).filter((m) => m.role === "user").map((m) => m.text)).toEqual([
      "change it",
      "again",
    ])
  })
})
