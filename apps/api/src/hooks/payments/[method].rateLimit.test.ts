import type { Platform } from "@openmers/core"
import { Hono } from "hono"
import { describe, expect, it } from "vitest"
import type { CommerceConfigSource } from "../../commerce/config"
import type { AppEnv } from "../../http/env"
import { paymentWebhook } from "./[method]"

/** Route over a fake method whose browser return is any `token=` body; the limiter allows `budget` calls. */
function route(budget: number) {
  const keys: string[] = []
  const rateLimit = async (key: string) => {
    keys.push(key)
    return keys.length <= budget ? { ok: true } : { ok: false, retryAfter: 30 }
  }
  const method = {
    id: 1,
    code: "fake",
    args: {},
    handler: {
      verifyWebhook: async () => null,
      browserReturn: ({ body }: { body: string }) => (body.startsWith("token=") ? body : null),
      fetchStatus: async () => ({ kind: "refundSync", reservationPublicId: "" }),
    },
  }
  const commerce = {
    get: async () => ({
      payments: { byCode: (code: string) => (code === "fake" ? method : null) },
    }),
  } as unknown as CommerceConfigSource
  const app = new Hono<AppEnv>()
  app.use("*", async (c, next) => {
    c.set("requestId", "req_test")
    await next()
  })
  app.post(
    "/hooks/payments/:method",
    paymentWebhook({ platform: { rateLimit } as unknown as Platform, commerce, log: () => {} }),
  )
  const send = (body: string) =>
    app.request("http://shop.test/hooks/payments/fake", {
      method: "POST",
      body,
      headers: { "cf-connecting-ip": "203.0.113.7" },
    })
  return { send, keys }
}

describe("payment browser return rate limit", () => {
  it("limits the unsigned browser return per client and answers 429", async () => {
    const { send, keys } = route(1)
    expect((await send("token=a")).status).toBe(303)
    const limited = await send("token=b")
    expect(limited.status).toBe(429)
    expect(limited.headers.get("Retry-After")).toBe("30")
    expect(keys).toEqual(["hooks:return:fake:203.0.113.7", "hooks:return:fake:203.0.113.7"])
  })

  it("keeps the signed webhook exempt", async () => {
    const { send, keys } = route(0)
    expect((await send("{}")).status).toBe(400)
    expect(keys).toEqual([])
  })
})
