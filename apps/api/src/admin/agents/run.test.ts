import { afterEach, describe, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import { addAdmin, closeAll, harness } from "../agent/__testing__/harness"
import { eventLine } from "./run"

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
    const report = session.body.messages.at(-1)
    expect(report).toMatchObject({ role: "assistant" })
    expect(report.text).toContain("Agent run Catalog watcher finished: done")
    expect(report.text).toContain("All done")

    const sessions = await call("agent/sessions/list", {})
    expect(sessions.status).toBe(200)
    expect(sessions.body.items).toContainEqual(
      expect.objectContaining({
        id: res.body.sessionId,
        title: expect.stringMatching(/^Catalog watcher/),
      }),
    )

    const runs = await call("agents/runs/list", { publicId })
    expect(runs.status).toBe(200)
    expect(runs.body.items).toHaveLength(1)
    expect(runs.body.items[0]).toMatchObject({
      publicId: res.body.publicId,
      status: "done",
    })
  })

  it("appends a failed report and keeps the session listable", async () => {
    const provider = {
      id: "broken",
      model: "broken-model",
      async *stream() {
        yield* [] as never[]
        throw new Error("provider down")
      },
    }
    const { call } = await harness({ provider, effort: "high" })
    const created = await call("agents/create", {
      name: "Broken watcher",
      category: "Operations",
      triggerKind: "manual",
      instructions: "Fail.",
      allowedTools: [],
    })
    const res = await call("agents/run", { publicId: created.body.publicId })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: "failed", summary: null })

    const session = await call("agent/sessions/get", { id: res.body.sessionId })
    expect(session.status).toBe(200)
    expect(session.body.messages.at(-1)).toMatchObject({
      role: "assistant",
      text: "Agent run Broken watcher finished: failed",
    })
    const sessions = await call("agent/sessions/list", {})
    expect(sessions.body.items).toContainEqual(expect.objectContaining({ id: res.body.sessionId }))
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

  it("refuses a manual run by an admin who does not own the agent", async () => {
    const { provider } = fakeProvider([{ text: "ok" }])
    const { call, sqlite } = await harness({ provider, effort: "high" })
    const created = await call("agents/create", {
      name: "Owned",
      category: "Content",
      triggerKind: "manual",
      instructions: "Do nothing.",
      allowedTools: [],
    })
    const other = { email: "other@example.com", password: "other-password-123" }
    await addAdmin(sqlite, { code: "agentUser", permissions: ["agent:use"], ...other })
    expect((await call("auth/login", other)).status).toBe(200)
    expect((await call("agents/get", { publicId: created.body.publicId })).status).toBe(200)
    expect((await call("agents/run", { publicId: created.body.publicId })).status).toBe(403)
  })

  it("refuses a manual run when the daily limit is used up", async () => {
    const { provider, requests } = fakeProvider([{ text: "never" }])
    const h = await harness({ provider, effort: "high" })
    const created = await h.call("agents/create", {
      name: "Limited",
      category: "Operations",
      triggerKind: "manual",
      instructions: "Check.",
      allowedTools: ["products_list"],
    })
    await h.call("agent/usage/setLimit", { limit: 10 })
    const { body: session } = await h.call("agent/sessions/create", {})
    const row = h.sqlite.write
      .prepare("SELECT id FROM agent_sessions WHERE public_id = ?")
      .get(session.id) as { id: number }
    h.sqlite.write
      .prepare(
        `INSERT INTO agent_messages (session_id, seq, role, content, usage, created_at)
         VALUES (?, 1, 'assistant', '{}', ?, ?)`,
      )
      .run(row.id, JSON.stringify({ prompt_tokens: 10, completion_tokens: 5 }), Date.now())
    const res = await h.call("agents/run", { publicId: created.body.publicId })
    expect(res.status).toBe(429)
    expect(requests).toHaveLength(0)
  })

  it("names the triggering record by its public id only", () => {
    expect(eventLine()).toBe("")
    expect(eventLine({ event: "order.placed", payload: { order: "ord_1", channel: 1 } })).toBe(
      '\n\n[Trigger event: order.placed {"order":"ord_1"}]',
    )
  })
})
