import { describe, expect, it } from "vitest"
import { isApiPath, withoutMissingFile } from "./apiPath"

describe("isApiPath", () => {
  it.each([
    "/admin",
    "/admin/",
    "/admin/orders/ord_1",
    "/rpc/admin/me",
    "/api/mcp",
    "/hooks/payments/stripe",
    "/storage/public/a.webp",
    "/.well-known/jwks.json",
  ])("sends %s to the API", (path) => expect(isApiPath(path)).toBe(true))

  it.each(["/", "/administration", "/api-guide", "/tr/admin", "/products/admin", "/account"])(
    "keeps %s in the shop",
    (path) => expect(isApiPath(path)).toBe(false),
  )
})

it("does not let browsers keep the admin page as one of its files", async () => {
  const html = () =>
    new Response("<html>", {
      headers: {
        "content-type": "text/html",
        "cache-control": "public, max-age=31536000, immutable",
      },
    })
  const missing = withoutMissingFile("/admin/assets/gone.js", html())
  expect([missing.status, missing.headers.get("cache-control")]).toEqual([404, "no-store"])
  expect(withoutMissingFile("/admin/home", html()).status).toBe(200)
  const file = new Response("1", { headers: { "content-type": "text/javascript" } })
  expect(withoutMissingFile("/admin/assets/there.js", file)).toBe(file)
})
