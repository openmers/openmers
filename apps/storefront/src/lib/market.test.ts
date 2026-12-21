import { describe, expect, it } from "vitest"
import { localPath, marketCookie, marketSwitchHref } from "./market"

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

describe("marketSwitchHref", () => {
  const alternates = [
    { lang: "en", path: "/products/pen" },
    { lang: "de", path: "/de/produkte/stift" },
  ]

  it("links to the page's alternate in the market's language", () => {
    expect(marketSwitchHref("/products/pen", alternates, { id: "de", lang: "de" })).toBe(
      "/de/produkte/stift?om_market=de",
    )
  })

  it("keeps the current path without an alternate for that language", () => {
    expect(marketSwitchHref("/products/pen", alternates, { id: "fr", lang: "fr" })).toBe(
      "/products/pen?om_market=fr",
    )
  })
})

describe("localPath", () => {
  it("keeps redirects single-slash and local", () => {
    expect(localPath("//evil.com")).toBe("/evil.com")
    expect(localPath("///evil.com")).toBe("/evil.com")
    expect(localPath("/products/pen")).toBe("/products/pen")
    expect(localPath("")).toBe("/")
    expect(localPath("///")).toBe("/")
  })
})
