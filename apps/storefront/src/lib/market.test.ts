import { describe, expect, it } from "vitest"
import { marketCookie } from "./market"

function request(cookie: string): Request {
  return new Request("https://shop.test/", { headers: { cookie } })
}

describe("marketCookie", () => {
  it("decodes a valid market cookie", () => {
    expect(marketCookie(request("om_market=tr%2Distanbul"))).toBe("tr-istanbul")
  })

  it("returns null for malformed percent encoding", () => {
    expect(marketCookie(request("om_market=%"))).toBeNull()
    expect(marketCookie(request("om_market=%E0%A4%A"))).toBeNull()
  })

  it("returns null when the cookie is absent", () => {
    expect(marketCookie(request("other=1"))).toBeNull()
  })
})
