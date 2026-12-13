import { describe, expect, it } from "vitest"
import { primaryLocation, redirectTarget } from "./domainRedirect"

describe("redirectTarget", () => {
  it("keeps the visitor path and query on the configured primary domain", () => {
    expect(
      redirectTarget(
        "https://shop.test/products/red-shirt?color=red&size=m",
        "https://primary.test/api/catalog/channel-info",
      ),
    ).toBe("https://primary.test/products/red-shirt?color=red&size=m")
  })

  it("refuses a same-host or non-HTTP target to avoid a redirect loop", () => {
    expect(
      redirectTarget("https://shop.test/a", "https://shop.test/api/catalog/channel-info"),
    ).toBeNull()
    expect(redirectTarget("https://shop.test/a", "javascript:alert(1)")).toBeNull()
    expect(redirectTarget("https://shop.test/a", "not a url")).toBeNull()
  })
})

describe("primaryLocation", () => {
  it("asks the API with the visitor host and follows a 301 manually", async () => {
    const seen: string[] = []
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen.push(url)
      seen.push(new Headers(init.headers).get("x-openmers-host") ?? "")
      return new Response(null, {
        status: 301,
        headers: { location: "https://primary.test/api/catalog/channel-info" },
      })
    }) as typeof fetch
    const request = new Request("https://secondary.test/products/a?q=1", {
      headers: { host: "secondary.test" },
    })
    expect(await primaryLocation(request, fetchImpl)).toBe("https://primary.test/products/a?q=1")
    expect(seen).toEqual(["http://localhost:3000/api/catalog/channel-info", "secondary.test"])
  })

  it("does not redirect a serving host", async () => {
    const fetchImpl = (async () => new Response("{}")) as typeof fetch
    const request = new Request("https://serving.test/products/a", {
      headers: { host: "serving.test" },
    })
    expect(await primaryLocation(request, fetchImpl)).toBeNull()
  })
})
