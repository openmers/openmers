import { describe, expect, it } from "vitest"
import { createResendEmailProvider } from "./index"

const KEY = "re_test_key"
const message = {
  to: "ada@example.com",
  from: "Shop <no-reply@example.com>",
  subject: "Order 1001",
  html: "<p>Hi</p>",
  text: "Hi",
  idempotencyKey: "evt_0000000001",
}

function fake(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = []
  const provider = createResendEmailProvider({
    apiKey: KEY,
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      return typeof body === "string"
        ? new Response(body, { status })
        : Response.json(body, { status })
    }) as unknown as typeof fetch,
  })
  return { provider, calls }
}

describe("resend e-mail provider", () => {
  it("sends one message with the outbox id as idempotency key", async () => {
    const { provider, calls } = fake(200, { id: "mail_1" })
    const headers = { "List-Unsubscribe": "<https://shop.test/u>" }
    expect(await provider.send({ ...message, headers, replyTo: "help@example.com" })).toEqual({
      providerId: "mail_1",
    })
    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe("https://api.resend.com/emails")
    expect(calls[0]?.init.headers).toEqual({
      authorization: `Bearer ${KEY}`,
      "content-type": "application/json",
      "idempotency-key": "evt_0000000001",
    })
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      from: message.from,
      to: ["ada@example.com"],
      reply_to: "help@example.com",
      subject: "Order 1001",
      html: "<p>Hi</p>",
      text: "Hi",
      headers,
    })
  })

  it("counts a key already used with another body as sent, a request still running as failed", async () => {
    const used = fake(409, { name: "invalid_idempotent_request", message: "used" })
    expect(await used.provider.send(message)).toEqual({ providerId: "evt_0000000001" })
    const running = fake(409, { name: "concurrent_idempotent_requests", message: "wait" })
    await expect(running.provider.send(message)).rejects.toThrow(/concurrent_idempotent_requests/)
  })

  it("throws a readable error without the key, also for a reply that is not JSON", async () => {
    const refused = fake(401, { name: "validation_error", message: `API key ${KEY} is invalid` })
    const error = await refused.provider.send(message).catch((e: Error) => e)
    expect(String(error)).toContain("401 validation_error")
    expect(String(error)).not.toContain(KEY)
    await expect(fake(502, "bad gateway").provider.send(message)).rejects.toThrow(/502/)
    await expect(fake(200, "ok").provider.send(message)).rejects.toThrow(/200/)
  })
})
