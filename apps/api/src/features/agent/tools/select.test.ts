import { admin } from "@openmers/contract"
import { describe, expect, it } from "vitest"
import { rpcAdminRoutes } from "../../../rpc"
import { fakeProvider } from "../__testing__/fakeProvider"
import { NOW, started } from "../__testing__/loopHarness"
import { runLoop } from "../loop"
import { appendPageMarker } from "../pageContext"
import type { ChatMessage, ToolDef } from "../providers/types"
import { agentTools } from "./registry"
import { OPEN_TOOL, toolsToSend } from "./select"

const tools = agentTools(admin, rpcAdminRoutes)
const names = (defs: readonly ToolDef[]) => defs.map((def) => def.function.name)
const user = (content: string): ChatMessage => ({ role: "user", content })
const calls = (name: string, args: unknown): ChatMessage => ({
  role: "assistant",
  content: null,
  tool_calls: [{ id: "c", type: "function", function: { name, arguments: JSON.stringify(args) } }],
})

describe("tools sent to the model", () => {
  it("starts small and names every tool in the opener", () => {
    const sent = toolsToSend(tools, [user("hello")])
    expect(sent.length).toBeLessThan(10)
    // Measured before this change: about 125,000 characters on every request.
    expect(JSON.stringify(sent).length).toBeLessThan(20_000)
    const index = sent[0]?.function.description ?? ""
    expect(tools.filter((tool) => !index.includes(tool.name))).toEqual([])
  })

  it("adds opened areas last, so the earlier list stays a prefix", () => {
    const first = names(toolsToSend(tools, [user("x")]))
    const history = [user("x"), calls(OPEN_TOOL, { areas: ["promotions"] })]
    const second = names(toolsToSend(tools, history))
    expect(second.slice(0, first.length)).toEqual(first)
    expect(second).toContain("promotions_create")
    expect(names(toolsToSend(tools, [...history, calls("menus_set", {})]))).toContain("menus_get")
  })

  it.each([
    ["/products/prd_1", "products_update"],
    ["/settings/shipping/new", "shipping_methods_create"],
    ["/settings/payments", "payment_methods_update"],
    ["/blog/new", "posts_create"],
    ["/settings/api-keys", "apiKeys_revoke"],
  ])("loads the area of the open admin page %s", (path, name) => {
    expect(names(toolsToSend(tools, [user(appendPageMarker("x", path))]))).toContain(name)
  })

  it("never sends more than 120 tools", () => {
    const areas = [...new Set(tools.map((tool) => tool.path[1]))]
    const sent = names(toolsToSend(tools, [calls(OPEN_TOOL, { areas })]))
    expect(sent.length).toBeLessThanOrEqual(120)
    expect(sent).toContain("wishlist_settings_get")
  })

  it("sends a short list whole, without the opener", () => {
    const few = tools.slice(0, 5)
    expect(toolsToSend(few, [])).toEqual(few.map((tool) => tool.def))
  })

  it("opens an area during a turn and offers its tools in the next step", async () => {
    const { platform, held } = await started("make a discount")
    const { provider, requests } = fakeProvider([
      { calls: [[OPEN_TOOL, '{"areas":["promotions"]}']] },
      { calls: [[OPEN_TOOL, '{"areas":["nope"]}']] },
      { text: "ok" },
    ])
    const invoke = async () => ({})
    await runLoop(
      { platform, provider, tools, invoke, effort: "low", now: () => NOW, publish: () => {} },
      held,
    )
    expect(names(requests[0]?.tools ?? [])).not.toContain("promotions_create")
    expect(names(requests[1]?.tools ?? [])).toContain("promotions_create")
    expect(requests[2]?.messages.at(-1)).toMatchObject({
      role: "tool",
      content: expect.stringContaining("INVALID_INPUT"),
    })
  })
})
