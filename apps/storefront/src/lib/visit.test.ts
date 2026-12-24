import { expect, it } from "vitest"
import { visitFrom, visitSource, visitStep } from "./visit"

it("names the step of a page", () => {
  const cart = (items: []) => ({ name: "cart_viewed", data: { currency: "USD", total: 0, items } })
  expect(visitStep(null)).toBe("page")
  expect(visitStep(cart([]) as never)).toBe("page")
  expect(visitStep({ name: "search_submitted", data: { query: "mug" } })).toBe("page")
})

it("tells where a visitor came from", () => {
  const page = "https://shop.test/products/mug"
  expect(visitSource(`${page}?utm_source=News`, "https://www.search.test/")).toBe("News")
  expect(visitSource(page, "https://www.search.test/?q=mug")).toBe("search.test")
  expect(visitSource(page, "https://shop.test/")).toBe("")
  expect(visitSource(page, "")).toBe("")
})

it("refuses what is not a visit and keeps the country Cloudflare gives", () => {
  const headers = new Headers({ "user-agent": "Browser", "cf-ipcountry": "TR" })
  expect(
    visitFrom({ path: "/", step: "page", source: "News", campaign: " Spring " }, headers),
  ).toEqual({
    path: "/",
    step: "page",
    source: "news",
    campaign: "spring",
    agent: "Browser",
    country: "TR",
  })
  const search = { term: ` ${"m".repeat(300)}`, found: "x" }
  expect(visitFrom({ path: "/search", step: "page", search }, headers)?.search).toEqual({
    term: "m".repeat(200),
    found: false,
  })
  expect(visitFrom({ path: "https://x.test", step: "page" }, headers)).toBeNull()
  expect(visitFrom({ path: "/", step: "admin" }, headers)).toBeNull()
  expect(visitFrom(null, headers)).toBeNull()
})
