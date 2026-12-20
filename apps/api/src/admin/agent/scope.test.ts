import { afterEach, describe, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import { closeAll, harness, type Json, NOW, settle } from "./__testing__/harness"

afterEach(closeAll)

const refundCall = JSON.stringify({ id: "pay_1", amount: 500, idempotencyKey: "refund-key-1" })

describe("agent session scope", () => {
  it("keeps a run agent's allowed tools after approval and fails a call outside them", async () => {
    const { provider, requests } = fakeProvider([
      { calls: [["payments_refund", refundCall]] },
      { text: "Understood." },
    ])
    const h = await harness({ provider, effort: "high" })
    const created = await h.call("agents/create", {
      name: "Refunder",
      category: "Operations",
      triggerKind: "manual",
      instructions: "Refund it.",
      allowedTools: ["products_list", "payments_refund"],
    })
    expect(created.status).toBe(200)
    const run = await h.call("agents/run", { publicId: created.body.publicId })
    expect(run.status).toBe(200)
    const sessionId = run.body.sessionId as string
    const pending = await settle(h.call, sessionId)
    expect(pending.toolCalls[0]).toMatchObject({
      name: "payments_refund",
      status: "pending_approval",
    })

    // The agent's list shrank while the call waited: approving must not run the refund.
    h.sqlite.write.prepare(`UPDATE agents SET allowed_tools = '["products_list"]'`).run()
    const approved = await h.call("agent/approve", {
      sessionId,
      callId: pending.toolCalls[0].callId,
      decision: "approve",
    })
    expect(approved.status).toBe(200)
    const after = await settle(h.call, sessionId)
    expect(after.toolCalls[0]).toMatchObject({
      status: "failed",
      resultSummary: "error: UNKNOWN_TOOL",
    })
    expect(requests).toHaveLength(2)
    expect(requests[1]?.tools.map((tool) => tool.function.name)).toEqual(["products_list"])
  })

  it("hides a session that belongs to another channel", async () => {
    const h = await harness({ provider: fakeProvider([]).provider, effort: "high" })
    const { body: session } = await h.call("agent/sessions/create", {})
    expect((await h.call("agent/sessions/get", { id: session.id })).status).toBe(200)
    h.sqlite.write
      .prepare(
        `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
         VALUES ('chn_2', 'other', 'USD', '["USD"]', '["en"]', ?, ?)`,
      )
      .run(NOW, NOW)
    h.sqlite.write
      .prepare(
        "UPDATE agent_sessions SET channel_id = (SELECT id FROM channels WHERE code = 'other')",
      )
      .run()
    const sessionId = session.id
    const tries: [string, Json][] = [
      ["agent/sessions/get", { id: sessionId }],
      ["agent/send", { sessionId, text: "hi" }],
      ["agent/approve", { sessionId, callId: "call_1", decision: "approve" }],
      ["agent/undo", { sessionId, messageSeq: 1 }],
      ["agent/events", { sessionId }],
    ]
    for (const [path, input] of tries) {
      expect([path, (await h.call(path, input)).status]).toEqual([path, 404])
    }
  })

  it("parks a usage limit change for approval", async () => {
    const { provider } = fakeProvider([{ calls: [["agent_usage_set_limit", '{"limit":10}']] }])
    const h = await harness({ provider, effort: "high" })
    const { body: session } = await h.call("agent/sessions/create", {})
    expect((await h.call("agent/send", { sessionId: session.id, text: "cap it" })).status).toBe(200)
    const view = await settle(h.call, session.id)
    expect(view.toolCalls[0]).toMatchObject({
      name: "agent_usage_set_limit",
      risk: "money",
      status: "pending_approval",
    })
    expect((await h.call("agent/usage/get")).body).toEqual({ used: 0, limit: 0 })
  })
})
