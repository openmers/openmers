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

  it("skips safe methods, JSON bodies and requests without a Content-Type", async () => {
    const evil = { origin: "http://evil.test" }
    expect(await status("/rpc/x", { ...FORM, ...evil }, "GET")).toBe(200)
    expect(await status("/rpc/x", { ...evil, "content-type": "application/json" })).toBe(200)
    expect(await status("/rpc/x", evil)).toBe(200)
  })

  it("exempts requests with an Authorization header and signed webhook paths", async () => {
    const evil = { ...FORM, origin: "http://evil.test" }
    expect(await status("/rpc/x", { ...evil, authorization: "Bearer k" })).toBe(200)
    expect(await status("/hooks/pay", evil)).toBe(200)
  })
})
