import { afterEach, describe, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import { addAdmin, closeAll, HOST, harness, settle } from "./__testing__/harness"

afterEach(closeAll)

const post = (
  h: Awaited<ReturnType<typeof harness>>,
  path: string,
  body: unknown,
  cookie: string,
) =>
  h.app.request(`http://${HOST}/rpc/admin/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  })

describe("admin agent usage", () => {
  it("reports usage, sets the channel limit and refuses sends at the limit", async () => {
    const { provider } = fakeProvider([{ text: "ok" }])
    const h = await harness({ provider, effort: "high" })
    const { body: created } = await h.call("agent/sessions/create", {})
    const sessionId = created.id as string

    expect((await h.call("agent/usage/get")).body).toEqual({ used: 0, limit: 0 })
    expect((await h.call("agent/usage/setLimit", { limit: 150 })).body).toEqual({
      used: 0,
      limit: 150,
    })

    const session = h.sqlite.write
      .prepare("SELECT id, channel_id FROM agent_sessions WHERE public_id = ?")
      .get(sessionId) as { id: number; channel_id: number }
    h.sqlite.write
      .prepare(
        `INSERT INTO agent_messages (session_id, seq, role, content, usage, created_at)
         VALUES (?, 1, 'assistant', '{}', ?, ?)`,
      )
      .run(session.id, JSON.stringify({ prompt_tokens: 100, completion_tokens: 50 }), Date.now())
    expect((await h.call("agent/usage/get")).body).toEqual({ used: 150, limit: 150 })

    const refused = await post(h, "agent/send", { sessionId, text: "hello" }, h.cookie())
    expect(refused.status).toBe(429)
    expect(await refused.json()).toMatchObject({
      code: "TOO_MANY",
      message: "Daily AI limit reached",
    })

    // 0 makes the limit unlimited again, so the same session can send.
    expect((await h.call("agent/usage/setLimit", { limit: 0 })).body).toEqual({
      used: 150,
      limit: 0,
    })
    const sent = await post(h, "agent/send", { sessionId, text: "hello" }, h.cookie())
    expect(sent.status).toBe(200)
    await settle(h.call, sessionId)
  })

  it("requires settings:read to read usage and settings:write to change the limit", async () => {
    const h = await harness()
    await addAdmin(h.sqlite, {
      code: "usage_reader",
      email: "usage-reader@example.com",
      password: "usage-reader-123",
      permissions: ["settings:read"],
    })
    const login = await post(
      h,
      "auth/login",
      { email: "usage-reader@example.com", password: "usage-reader-123" },
      "",
    )
    const setCookie = login.headers.getSetCookie().find((c) => c.startsWith("om_a="))
    const cookie = setCookie?.split(";")[0] ?? ""
    expect((await post(h, "agent/usage/get", {}, cookie)).status).toBe(200)
    expect((await post(h, "agent/usage/setLimit", { limit: 10 }, cookie)).status).toBe(403)
  })
})
