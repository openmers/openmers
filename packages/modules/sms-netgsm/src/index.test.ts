import { expect, it } from "vitest"
import { createNetgsmSmsProvider } from "./index"

const message = {
  to: "+905551112233",
  from: "SHOP",
  text: "Siparişiniz kargoya verildi",
  idempotencyKey: "evt_1",
}

/** Answers as the provider's sandbox does; `replies` are the `/send` answers in order. */
function fake(apiKey: string, replies: [status: number, body: unknown][], signIn = 200) {
  const calls: { path: string; token: string | null; body: Record<string, unknown> }[] = []
  let issued = 0
  const provider = createNetgsmSmsProvider({
    apiKey,
    fetch: (async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname
      calls.push({
        path,
        token: new Headers(init.headers).get("authorization"),
        body: JSON.parse(String(init.body)),
      })
      if (path.startsWith("/auth/")) {
        issued += 1
        return Response.json(
          signIn === 200
            ? { access_token: `t${issued}`, expires_in: 86400 }
            : { code: "invalid_refresh_token", message: `no such key ${apiKey}` },
          { status: signIn },
        )
      }
      const [status, body] = replies.shift() ?? [500, {}]
      return Response.json(body, { status })
    }) as unknown as typeof fetch,
  })
  return { provider, calls, sends: () => calls.filter((c) => c.path === "/sms/v3/send") }
}

const queued = { jobId: "179", status: "QUEUED", accepted: 1, rejected: 0, rejectedItems: [] }

it("signs in once, sends in E.164 and keeps Turkish letters", async () => {
  const api = fake("key-1", [
    [202, queued],
    [202, queued],
  ])
  expect(await api.provider.send(message)).toEqual({ providerId: "179" })
  await api.provider.send({ ...message, text: "Your order is on its way" })
  expect(api.calls.map((c) => c.path)).toEqual([
    "/auth/v3/token/refresh",
    "/sms/v3/send",
    "/sms/v3/send",
  ])
  expect(api.calls[0]?.body).toEqual({ refresh_token: "key-1" })
  expect(api.sends()[0]).toMatchObject({
    token: "Bearer t1",
    body: {
      sender: "SHOP",
      messages: [{ text: message.text, recipient: "+905551112233" }],
      encoding: "TURKISH",
      iysFilter: "NONE",
    },
  })
  expect(api.sends()[1]?.body.encoding).toBe("DEFAULT")
})

it("takes a new token once when the old one ended", async () => {
  const api = fake("key-2", [
    [202, queued],
    [401, { code: "UNAUTHENTICATED" }],
    [202, queued],
  ])
  await api.provider.send(message)
  expect(await api.provider.send(message)).toEqual({ providerId: "179" })
  expect(api.sends().map((c) => c.token)).toEqual(["Bearer t1", "Bearer t1", "Bearer t2"])
})

it("gives up on a refused number and throws on everything else, without the key", async () => {
  const refused = {
    code: "NO_DELIVERABLE_MESSAGES",
    rejectedItems: [{ index: 0, reason: "INVALID_RECIPIENT" }],
  }
  const api = fake("key-3", [
    [422, refused],
    [422, { code: "REJECTED_HEADER", message: "NOT_REGISTERED" }],
    [503, "down"],
  ])
  expect(await api.provider.send(message)).toEqual({
    rejected: expect.stringContaining("INVALID_RECIPIENT"),
  })
  await expect(api.provider.send(message)).rejects.toThrow(/NOT_REGISTERED/)
  await expect(api.provider.send(message)).rejects.toThrow(/503/)
  const error = await fake("key-4", [], 401).provider.send(message).catch(String)
  expect(error).toContain("invalid_refresh_token")
  expect(error).not.toContain("key-4")
})
