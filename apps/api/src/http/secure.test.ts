import { Hono } from "hono"
import { describe, expect, it } from "vitest"
import type { AppEnv } from "./env"
import { isHttps, type SecureOptions, secureResponse } from "./secure"

function app(forced?: boolean, options?: SecureOptions) {
  const hono = new Hono<AppEnv>()
  hono.get("/https", (c) => c.json({ https: isHttps(c, forced) }))
  hono.get("/secure", (c) => secureResponse(c, c.text("ok"), options))
  return hono
}

async function https(url: string, headers: Record<string, string> = {}, forced?: boolean) {
  const res = await app(forced).request(url, { headers })
  return ((await res.json()) as { https: boolean }).https
}

describe("isHttps", () => {
  it("lets a forced value win over the URL and proxy header", async () => {
    expect(await https("https://api.test/https", {}, false)).toBe(false)
    expect(await https("http://api.test/https", {}, true)).toBe(true)
    expect(await https("http://api.test/https", { "x-forwarded-proto": "https" }, false)).toBe(
      false,
    )
  })

  it("reads the request URL, then x-forwarded-proto", async () => {
    expect(await https("https://api.test/https")).toBe(true)
    expect(await https("http://api.test/https")).toBe(false)
    expect(await https("http://api.test/https", { "x-forwarded-proto": "https" })).toBe(true)
    expect(await https("http://api.test/https", { "x-forwarded-proto": "http" })).toBe(false)
  })
})

describe("secureResponse", () => {
  it("writes HSTS only on HTTPS responses", async () => {
    const secure = await app().request("https://api.test/secure")
    expect(secure.headers.get("strict-transport-security")).toContain("max-age=")
    expect(secure.headers.get("x-frame-options")).toBe("DENY")

    const plain = await app().request("http://api.test/secure")
    expect(plain.headers.get("strict-transport-security")).toBeNull()
    expect(plain.headers.get("x-frame-options")).toBe("DENY")

    const forced = await app(undefined, { https: false }).request("https://api.test/secure")
    expect(forced.headers.get("strict-transport-security")).toBeNull()
  })
})
