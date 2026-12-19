import { describe, expect, it } from "vitest"
import type { ChannelInfo } from "./api"
import { checkoutPath, checkoutReturnPath, resolveCheckoutRoute } from "./checkoutRoutes"

const info: ChannelInfo = { code: "web", type: "b2c", defaultLang: "en", langs: ["en", "pt-BR"] }

describe("checkout paths", () => {
  it("drops the prefix for the default language only", () => {
    expect(checkoutPath("EN", "en")).toBe("/checkout")
    expect(checkoutPath("de", "en")).toBe("/de/checkout")
    expect(checkoutReturnPath("en", "en")).toBe("/checkout/return")
    expect(checkoutReturnPath("de", "en")).toBe("/de/checkout/return")
  })
})

describe("resolveCheckoutRoute", () => {
  it("returns null for an unknown language", () => {
    expect(resolveCheckoutRoute("fr", info, "checkout")).toBeNull()
  })

  it("redirects the default language prefix", () => {
    expect(resolveCheckoutRoute("EN", info, "checkout")).toEqual({ redirect: "/checkout" })
    expect(resolveCheckoutRoute("en", info, "return")).toEqual({ redirect: "/checkout/return" })
  })

  it("matches case-insensitively and keeps the channel casing", () => {
    expect(resolveCheckoutRoute("pt-br", info, "checkout")).toMatchObject({
      route: {
        lang: "pt-BR",
        checkoutPath: "/pt-BR/checkout",
        returnPath: "/pt-BR/checkout/return",
      },
    })
  })

  it("uses the default language without a prefix", () => {
    expect(resolveCheckoutRoute(undefined, info, "return")).toMatchObject({
      route: { lang: "en", checkoutPath: "/checkout", returnPath: "/checkout/return" },
    })
  })
})
