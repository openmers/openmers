import { expect, it } from "vitest"
import { shopOrigin } from "./shopOrigin"

const channel = (...domains: string[]) => ({
  domains: domains.map((domain, i) => ({
    domain,
    isPrimary: i === 0,
    secondaryMode: i === 0 ? null : "serve",
  })),
})
const split = { storefrontUrl: "https://shop.test", publicUrl: "https://api.test" }

it("keeps scheme and port of the one configured address", () => {
  const publicUrl = "http://localhost:3210"
  expect(shopOrigin(channel("localhost"), { publicUrl })).toBe(publicUrl)
  expect(shopOrigin(channel("192.168.1.5"), { publicUrl: "http://192.168.1.5:3000/" })).toBe(
    "http://192.168.1.5:3000",
  )
})

it("never sends shoppers to an API that has its own address", () => {
  expect(shopOrigin(channel("api.test"), split)).toBe("https://shop.test")
  expect(shopOrigin(channel("api.test"), { ...split, host: "api.test" })).toBe("https://shop.test")
  expect(shopOrigin(channel(), split)).toBe("https://shop.test")
})

it("sends the default channel to the configured address, whatever host opened setup", () => {
  const first = { ...channel("203.0.113.5"), isDefault: true }
  const publicUrl = "https://shop.test"
  expect(shopOrigin(first, { publicUrl, host: "203.0.113.5" })).toBe(publicUrl)
  expect(shopOrigin({ ...channel("old.test"), isDefault: true }, { publicUrl })).toBe(publicUrl)
})

it("prefers another channel's own domains, and the one the shopper is on", () => {
  const own = channel("brand.com", "brand.de")
  expect(shopOrigin(own, split)).toBe("https://brand.com")
  expect(shopOrigin(own, { ...split, host: "Brand.de:443" })).toBe("https://brand.de")
  expect(shopOrigin(own, { ...split, host: "evil.test" })).toBe("https://brand.com")
})

it("is unknown with neither a domain nor an address", () => {
  expect(shopOrigin(channel(), {})).toBeUndefined()
})
