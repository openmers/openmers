import { Hono } from "hono"
import { describe, expect, it } from "vitest"
import type { AppEnv } from "../http/env"
import { csrfOrigin } from "./csrfOrigin"

function app() {
  const a = new Hono<AppEnv>()
  a.use("*", csrfOrigin())
  a.all("*", (c) => c.text("ok"))
  return a
}

const FORM = { "content-type": "application/x-www-form-urlencoded" }

async function status(path: string, headers: Record<string, string>, method = "POST") {
  return (await app().request(`http://shop.test${path}`, { method, headers })).status
}

describe("csrfOrigin", () => {
  it("lets a same-origin form post through", async () => {
    expect(await status("/rpc/x", { ...FORM, origin: "http://shop.test" })).toBe(200)
  })

  it("rejects a form post from another origin, a null origin or no origin", async () => {
    expect(await status("/rpc/x", { ...FORM, origin: "http://evil.test" })).toBe(403)
    expect(await status("/rpc/x", { ...FORM, origin: "null" })).toBe(403)
    expect(await status("/rpc/x", FORM)).toBe(403)
  })

  it("checks text/plain and multipart bodies, with parameters and any case", async () => {
    const evil = { origin: "http://evil.test" }
    expect(await status("/rpc/x", { ...evil, "content-type": "text/plain;charset=UTF-8" })).toBe(
      403,
    )
    expect(await status("/rpc/x", { ...evil, "content-type": "Multipart/Form-Data; b=1" })).toBe(
      403,
    )
  })

  it("skips safe methods and JSON bodies", async () => {
    const evil = { origin: "http://evil.test" }
    expect(await status("/rpc/x", { ...FORM, ...evil }, "GET")).toBe(200)
    expect(await status("/rpc/x", { ...evil, "content-type": "application/json" })).toBe(200)
  })

  it("rejects a body-less post from a foreign or null origin", async () => {
    expect(await status("/rpc/admin/auth/logout", { origin: "http://evil.test" })).toBe(403)
    expect(await status("/rpc/x", { origin: "null" })).toBe(403)
    const crossSite = { origin: "http://evil.test", "sec-fetch-site": "cross-site" }
    expect(await status("/rpc/x", crossSite)).toBe(403)
  })

  it("lets a body-less post through same-origin, without Origin or behind the dev proxy", async () => {
    expect(await status("/rpc/x", { origin: "http://shop.test" })).toBe(200)
    expect(await status("/rpc/x", {})).toBe(200)
    const proxied = { origin: "http://localhost:5173", "sec-fetch-site": "same-origin" }
    expect(await status("/rpc/x", proxied)).toBe(200)
    expect(await status("/rpc/x", { origin: "http://evil.test", authorization: "Bearer k" })).toBe(
      200,
    )
  })

  it("exempts requests with an Authorization header and signed webhook paths", async () => {
    const evil = { ...FORM, origin: "http://evil.test" }
    expect(await status("/rpc/x", { ...evil, authorization: "Bearer k" })).toBe(200)
    expect(await status("/hooks/pay", evil)).toBe(200)
  })
})
