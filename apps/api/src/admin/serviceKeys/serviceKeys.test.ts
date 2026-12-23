import { afterEach, expect, it, vi } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import { closeAll, harness, settle } from "../agent/__testing__/harness"

afterEach(closeAll)
const VALUE = "rl_live_abcdef_123456"

it("connects a service from the chat without the key ever reaching it", async () => {
  const headers = { Authorization: "Bearer {{RELOOP_KEY}}" }
  const { provider, requests } = fakeProvider([
    { calls: [["web_get", JSON.stringify({ url: "https://reloop.sh/llms.txt" })]] },
    {
      calls: [
        [
          "serviceKeys_request",
          JSON.stringify({ name: "RELOOP_KEY", hosts: ["api.reloop.sh"], reason: "To send" }),
        ],
      ],
    },
    { calls: [["web_get", JSON.stringify({ url: "https://api.reloop.sh/domains", headers })]] },
    { text: "Connected." },
  ])
  const h = await harness({ provider, effort: "low", models: [] } as never)
  const fetch = vi.fn(async (_url: string, init: RequestInit) => ({
    status: 200,
    headers: new Headers({ "content-type": "application/json" }),
    text: JSON.stringify({ sent: init.headers }),
    cut: false,
  }))
  Object.assign(h.platform, { outside: { fetch, resolve: async () => ["93.184.216.34"] } })

  const id = (await h.call("agent/sessions/create", {})).body.id
  await h.call("agent/send", { sessionId: id, text: "connect reloop.sh" })
  let view = await settle(h.call, id)
  const card = view.toolCalls.at(-1)
  expect(card).toMatchObject({ name: "serviceKeys_request", status: "pending_approval" })
  // going on without a saved key gives the agent nothing
  expect((await h.call("serviceKeys/request", JSON.parse(card.input))).status).toBe(404)

  const saved = await h.call("serviceKeys/save", {
    name: "RELOOP_KEY",
    hosts: ["api.reloop.sh"],
    value: VALUE,
  })
  expect(saved.body).toMatchObject({ name: "RELOOP_KEY", ending: "3456" })
  await h.call("agent/approve", { sessionId: id, callId: card.callId, decision: "approve" })
  view = await settle(h.call, id)
  expect(view.messages.at(-1).text).toBe("Connected.")
  expect(fetch.mock.calls.at(-1)?.[1].headers).toMatchObject({ authorization: `Bearer ${VALUE}` })

  // neither the model, the stored chat nor the audit log holds the value
  const stored = ["agent_messages", "agent_tool_calls", "audit_log", "service_keys"].map((table) =>
    h.sqlite.write.prepare(`SELECT * FROM ${table}`).all(),
  )
  expect(JSON.stringify([requests, stored])).not.toContain(VALUE)
})
