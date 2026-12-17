import { afterEach, describe, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import { closeAll, harness } from "../agent/__testing__/harness"

afterEach(closeAll)

describe("agent manual runs", () => {
  it("creates a session, keeps only allowed tools and stores the run summary", async () => {
    const { provider, requests } = fakeProvider([
      {
        calls: [
          ["products_list", '{"limit":5}'],
          ["agents_list", "{}"],
        ],
      },
      { text: "All done" },
    ])
    const { call } = await harness({ provider, effort: "high" })
    const created = await call("agents/create", {
      name: "Catalog watcher",
      category: "Operations",
      triggerKind: "manual",
      instructions: "Check the catalog.",
      allowedTools: ["products_list"],
    })
    expect(created.status).toBe(200)
    const publicId = created.body.publicId as string

    const res = await call("agents/run", { publicId })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      trigger: "manual",
      status: "done",
      summary: "All done",
    })
    expect(res.body.finishedAt).not.toBeNull()
    expect(res.body.sessionId).toMatch(/^ags_/)

    const offered = requests[0]?.tools.map((tool) => tool.function.name) ?? []
    expect(offered).toEqual(["products_list"])

    const session = await call("agent/sessions/get", { id: res.body.sessionId })
    expect(session.status).toBe(200)
    expect(session.body.messages[0]).toMatchObject({
      role: "user",
      text: "Check the catalog.",
    })
    expect(session.body.toolCalls).toMatchObject([
      { name: "products_list", status: "done" },
      { name: "agents_list", status: "failed", resultSummary: "error: UNKNOWN_TOOL" },
    ])

    const runs = await call("agents/runs/list", { publicId })
    expect(runs.status).toBe(200)
    expect(runs.body.items).toHaveLength(1)
    expect(runs.body.items[0]).toMatchObject({
      publicId: res.body.publicId,
      status: "done",
    })
  })

  it("refuses a disabled agent and requires an LLM runtime", async () => {
    const { provider } = fakeProvider([{ text: "ok" }])
    const { call } = await harness({ provider, effort: "high" })
    const created = await call("agents/create", {
      name: "Off",
      category: "Content",
      triggerKind: "manual",
      instructions: "Do nothing.",
      allowedTools: [],
      enabled: false,
    })
    expect(created.status).toBe(200)
    expect((await call("agents/run", { publicId: created.body.publicId })).status).toBe(409)

    const off = await harness()
    expect((await off.call("agents/run", { publicId: created.body.publicId })).status).toBe(409)
  })
})
