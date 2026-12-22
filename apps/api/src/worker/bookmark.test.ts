import { expect, it } from "vitest"
import { withBookmark } from "./bookmark"

it("puts the bookmark on personal answers only", () => {
  const request = new Request("https://shop.test/")
  const answer = (cacheControl: string) =>
    withBookmark(
      new Response("", { headers: { "cache-control": cacheControl } }),
      "00000001-00000002-00000003",
      request,
    ).headers.get("set-cookie")
  expect(answer("private, no-store")).toContain("om_bm=00000001")
  expect(answer("public, max-age=60, s-maxage=300")).toBeNull()
})
