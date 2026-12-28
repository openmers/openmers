import { describe, expect, it } from "vitest"
import { listingSeo } from "./listingSeo"

const child = { name: "Wood stoves", href: "/collections/wood-stoves", facets: ["fuel:wood"] }
const seo = (facets: string[], more: Partial<Parameters<typeof listingSeo>[0]> = {}) =>
  listingSeo({
    collection: { robots: null, children: [{ ...child, facets: [] }, child] },
    basePath: "/collections/stoves",
    filters: { facets, sort: null },
    cursor: undefined,
    found: 3,
    ...more,
  })

describe("listingSeo", () => {
  it("lets the list and each further page of it stand for themselves", () => {
    expect(seo([])).toEqual({ canonicalPath: "/collections/stoves", robots: null, missing: false })
    expect(seo([], { cursor: "abc" }).canonicalPath).toBe("/collections/stoves?page=abc")
  })

  it("keeps a filter out of the index unless a collection stands for exactly it", () => {
    expect(seo(["fuel:gas"])).toMatchObject({
      canonicalPath: "/collections/stoves",
      robots: "noindex,follow",
    })
    expect(seo(["fuel:wood"])).toMatchObject({ canonicalPath: child.href, robots: null })
    expect(seo(["fuel:wood", "color:red"]).robots).toBe("noindex,follow")
    const sorted = { filters: { facets: ["fuel:wood"], sort: "price" as const } }
    expect(seo([], sorted).robots).toBe("noindex,follow")
  })

  it("answers an empty filter or page as missing, an empty collection only as unlisted", () => {
    expect(seo(["fuel:gas"], { found: 0 }).missing).toBe(true)
    expect(seo([], { found: 0, cursor: "abc" }).missing).toBe(true)
    expect(seo([], { found: 0 })).toMatchObject({ missing: false, robots: "noindex,follow" })
  })
})
