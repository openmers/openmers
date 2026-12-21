import { describe, expect, it, vi } from "vitest"
import type { RateLimitBinding } from "./bindings"
import { createRateLimit } from "./rate-limit"

function fakeLimiter(results: boolean[] | Error) {
  const keys: string[] = []
  const binding: RateLimitBinding = {
    async limit({ key }) {
      keys.push(key)
      if (results instanceof Error) throw results
      return { success: results.shift() ?? true }
    },
  }
  return { binding, keys }
}

describe("createRateLimit", () => {
  it("maps a successful check to ok", async () => {
    const { binding, keys } = fakeLimiter([true])
    expect(await createRateLimit({ general: binding })("channel:api:ip")).toEqual({ ok: true })
    expect(keys).toEqual(["channel:api:ip"])
  })

  it("reports retryAfter when the binding refuses", async () => {
    const first = fakeLimiter([false])
    expect(await createRateLimit({ general: first.binding }, { windowSeconds: 30 })("key")).toEqual(
      {
        ok: false,
        retryAfter: 30,
      },
    )
    const second = fakeLimiter([false])
    expect(await createRateLimit({ general: second.binding })("key")).toEqual({
      ok: false,
      retryAfter: 60,
    })
  })

  it("fails open and logs when the binding throws", async () => {
    const log = vi.fn()
    const { binding } = fakeLimiter(new Error("binding down"))
    expect(await createRateLimit({ general: binding }, { log })("key")).toEqual({ ok: true })
    expect(log).toHaveBeenCalledOnce()
  })

  it("logs one formatted line, not the raw error object, by default", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const { binding } = fakeLimiter(new Error("binding down"))
    expect(await createRateLimit({ general: binding })("key")).toEqual({ ok: true })
    expect(error).toHaveBeenCalledOnce()
    expect(error.mock.calls[0]).toHaveLength(1)
    expect(typeof error.mock.calls[0]?.[0]).toBe("string")
    error.mockRestore()
  })

  it("passes every request when no binding is configured", async () => {
    expect(await createRateLimit({})("key")).toEqual({ ok: true })
  })

  it("counts each budget on its own binding and falls back to the general one", async () => {
    const [general, strict, tight] = [fakeLimiter([]), fakeLimiter([]), fakeLimiter([])]
    const limit = createRateLimit({
      general: general.binding,
      strict: strict.binding,
      tight: tight.binding,
    })
    const keys = ["chn:api:1.2.3.4", "apiKey:7", "chn:login:1.2.3.4", "giftCardRedeem:ip:1.2.3.4"]
    for (const key of keys) await limit(key)
    expect(general.keys).toEqual(keys.slice(0, 2))
    expect(strict.keys).toEqual(keys.slice(2, 3))
    expect(tight.keys).toEqual(keys.slice(3))
    const only = fakeLimiter([])
    await createRateLimit({ general: only.binding })("coupon:cart:1")
    expect(only.keys).toEqual(["coupon:cart:1"])
  })
})
