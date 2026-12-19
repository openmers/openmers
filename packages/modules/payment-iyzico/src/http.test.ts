import { afterEach, describe, expect, it, vi } from "vitest"
import { type FetchLike, type IyzicoConfig, normalizeBaseUrl, postJson } from "./http"

function config(fetch: FetchLike, timeoutMs = 1000): IyzicoConfig {
  return { baseUrl: "https://api.test", apiKey: "key", secretKey: "secret", timeoutMs, fetch }
}

afterEach(() => {
  vi.useRealTimers()
})

describe("postJson", () => {
  it("posts the signed JSON body and parses the reply", async () => {
    const fetch = vi.fn<FetchLike>(async () => new Response('{"status":"success"}'))
    const result = await postJson(config(fetch), "/payment/test", { a: 1 })
    expect(result).toEqual({ status: "success" })
    const [url, init] = fetch.mock.calls[0] ?? []
    expect(url).toBe("https://api.test/payment/test")
    expect(init?.method).toBe("POST")
    expect(init?.body).toBe('{"a":1}')
    const headers = init?.headers as Record<string, string>
    expect(headers["content-type"]).toBe("application/json")
    expect(headers.authorization).toMatch(/^IYZWSv2 /)
    expect(headers["x-iyzi-rnd"]).toBeTruthy()
  })

  it("throws a descriptive error for a non-JSON reply", async () => {
    const fetch: FetchLike = async () => new Response("<html>bad gateway</html>", { status: 502 })
    await expect(postJson(config(fetch), "/p", {})).rejects.toThrow(
      "iyzico: invalid JSON response (http 502)",
    )
  })

  it("aborts the request once the timeout passes", async () => {
    // Real timers: signing awaits WebCrypto before the timeout is armed.
    let signal: AbortSignal | undefined
    const fetch: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        signal = init?.signal ?? undefined
        signal?.addEventListener("abort", () => reject(new Error("aborted")))
      })
    await expect(postJson(config(fetch, 10), "/p", {})).rejects.toThrow("aborted")
    expect(signal?.aborted).toBe(true)
  })

  it("clears the timer after success and after failure", async () => {
    vi.useFakeTimers()
    const ok: FetchLike = async () => new Response("{}")
    await postJson(config(ok), "/p", {})
    expect(vi.getTimerCount()).toBe(0)
    const fail: FetchLike = async () => {
      throw new Error("network down")
    }
    await expect(postJson(config(fail), "/p", {})).rejects.toThrow("network down")
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe("normalizeBaseUrl", () => {
  it("strips any number of trailing slashes only", () => {
    expect(normalizeBaseUrl("https://api.test/")).toBe("https://api.test")
    expect(normalizeBaseUrl("https://api.test///")).toBe("https://api.test")
    expect(normalizeBaseUrl("https://api.test/v1/")).toBe("https://api.test/v1")
    expect(normalizeBaseUrl("https://api.test")).toBe("https://api.test")
  })
})
