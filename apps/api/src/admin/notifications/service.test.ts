import { afterEach, expect, it, vi } from "vitest"
import { closeAll, harness } from "../agent/__testing__/harness"

afterEach(closeAll)

it("sends the shop's mail through a tried service and keeps its key", async () => {
  const h = await harness()
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => ({
    status: 202,
    headers: new Headers(),
    text: "{}",
    cut: false,
  }))
  Object.assign(h.platform, { outside: { fetch, resolve: async () => ["93.184.216.34"] } })
  await h.call("serviceKeys/save", {
    name: "RELAY_KEY",
    hosts: ["api.relay.test"],
    value: "abcdef",
  })
  expect((await h.call("notifications/list", {})).body.emailConfigured).toBe(false)

  const tried = await h.call("notifications/service/try", {
    name: "Relay",
    from: "shop@example.test",
    url: "https://api.relay.test/emails",
    headers: { Authorization: "Bearer {{RELAY_KEY}}" },
    body: { to: "{{to}}", subject: "{{subject}}", html: "{{html}}" },
  })
  expect(tried.body).toEqual({ status: "sent" })
  const list = await h.call("notifications/list", {})
  const summary = { name: "Relay", from: "shop@example.test", host: "api.relay.test" }
  expect(list.body.service).toEqual({ active: null, tried: summary })

  expect((await h.call("notifications/service/use", summary)).status).toBe(200)
  expect((await h.call("notifications/list", {})).body.emailConfigured).toBe(true)
  await h.call("notifications/testSend", { type: "order_placed", lang: "tr" })
  expect(fetch).toHaveBeenCalledTimes(2)

  expect((await h.call("serviceKeys/remove", { name: "RELAY_KEY" })).status).toBe(400)
  await h.call("notifications/service/stop", {})
  expect((await h.call("serviceKeys/remove", { name: "RELAY_KEY" })).status).toBe(200)
})
