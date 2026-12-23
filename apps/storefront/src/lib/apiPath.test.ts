import { describe, expect, it } from "vitest"
import { isApiPath } from "./apiPath"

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
