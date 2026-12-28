import { expect, it } from "vitest"
import { newsCookie, wantsNews } from "./checkoutNews"

it("keeps the box for news until the order is placed", () => {
  const kept = new Headers({ cookie: `a=b; ${newsCookie(true).split(";")[0]}` })
  expect(wantsNews(kept)).toBe(true)
  expect(wantsNews(new Headers({ cookie: "om_news=10" }))).toBe(false)
  expect(newsCookie(false)).toContain("Max-Age=0")
  const form = new FormData()
  form.set("action", "address")
  expect(wantsNews(kept, form)).toBe(false)
})
