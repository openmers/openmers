import { describe, expect, it } from "vitest"
import type { ChannelInfo } from "./api"
import { localPath, marketCookie, marketSwitchHref, pageMarket } from "./market"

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

describe("pageMarket", () => {
  const info = {
    defaultLang: "en",
    langs: ["en", "tr", "de"],
    markets: [
      { id: "eu", name: "Europe", currency: "EUR", lang: "en" },
      { id: "tr", name: "Türkiye", currency: "TRY", lang: "tr" },
      { id: "tr2", name: "Kıbrıs", currency: "USD", lang: "tr" },
    ],
  } as unknown as ChannelInfo

  it("shows a first-time visitor the first market of the page's language", () => {
    expect(pageMarket(info, null, "tr")?.id).toBe("tr")
    expect(pageMarket(info, "gone", "TR")?.id).toBe("tr")
  })

  it("keeps the visitor's own pick", () => {
    expect(pageMarket(info, "eu", "tr")?.id).toBe("eu")
  })

  it("keeps the shop's currency in its default language and without a matching market", () => {
    expect(pageMarket(info, null, "en")).toBeNull()
    expect(pageMarket(info, null, "de")).toBeNull()
    expect(pageMarket(null, null, "tr")).toBeNull()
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
