import { fireEvent, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const session = {
  id: "ags_1",
  title: "Packing",
  status: "running",
  model: "m",
  createdAt: 0,
  updatedAt: 0,
}

it("shows the page the agent asks about and reports what the frame read", async () => {
  const call = {
    messageSeq: 1,
    callId: "c1",
    name: "storeApps_drafts_look",
    input: '{"id":"sad_1","press":["Packed"]}',
    status: "running",
    resultSummary: null,
  }
  const { callsTo } = mockApi({
    "admin.me": me(["agent:use", "apps:read", "apps:write"]),
    "admin.agent.status": () => ({ configured: true, models: ["m"], defaultModel: "m" }),
    "admin.agent.sessions.list": () => ({ items: [session] }),
    "admin.agent.sessions.get": () => ({ session, messages: [], toolCalls: [call] }),
    "admin.storeApps.page": () => ({ name: "Board", entry: "p.tsx", modules: {}, revision: 3 }),
    "admin.storeApps.drafts.seen": () => ({ ok: true }),
  })
  renderApp("/s/ags_1")
  const outer = (await screen.findByTitle("Board")) as HTMLIFrameElement
  const view = { postMessage: vi.fn() }
  Object.defineProperty(outer, "contentWindow", { value: { 0: view } })
  const say = (data: unknown, source: unknown = view) =>
    fireEvent(window, new MessageEvent("message", { data, source: source as Window }))

  say({ type: "openmers:app:ready" })
  await waitFor(() => expect(view.postMessage).toHaveBeenCalled())
  expect(view.postMessage.mock.calls[0]?.[0]).toMatchObject({ look: ["Packed"], entry: "p.tsx" })
  say({ type: "openmers:app:error", message: "broken" })
  say({ type: "openmers:app:seen", text: "forged" }, window)
  say({ type: "openmers:app:seen", text: "Board" })
  await waitFor(() =>
    expect(callsTo("admin.storeApps.drafts.seen").map((c) => c.input)).toEqual([
      { id: "sad_1", revision: 3, text: "Board", errors: ["broken"] },
    ]),
  )
})
