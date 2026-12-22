import { expect, it } from "vitest"
import { siteOrigin } from "./siteOrigin"

const at = (url: string, headers: Record<string, string>) =>
  siteOrigin(new Request(url, { headers }))

it("names the visitor's host, not the server's own address", () => {
  const local = "http://localhost:4321/p"
  expect(at(local, { host: "shop.example:8080" })).toBe("http://shop.example:8080")
  expect(at(local, { host: "shop.example", "x-forwarded-proto": "https" })).toBe(
    "https://shop.example",
  )
  expect(at("https://shop.example/p", { host: "shop.example" })).toBe("https://shop.example")
  expect(at(local, { host: "a b" })).toBe("http://localhost:4321")
  expect(at(local, {})).toBe("http://localhost:4321")
  expect(at(local, { host: "shop.example", "x-forwarded-host": "evil.example" })).toBe(
    "http://shop.example",
  )
})
