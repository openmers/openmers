import { describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { loadCollectionPage, loadListing } from "./collectionPage"

const DATA = {
  publicId: "col_1",
  name: "Lamps",
  description: null,
  seoTitle: null,
  seoDescription: null,
  robots: null,
  parent: null,
  children: [],
  alternates: [],
} as unknown as Parameters<typeof loadCollectionPage>[1]

function fakeClient() {
  const catalog = {
    list: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
    facets: vi.fn().mockResolvedValue({ items: [] }),
  }
  return { client: { catalog } as unknown as ShopClient, catalog }
}

async function cursorFor(query: string): Promise<unknown> {
  const { client, catalog } = fakeClient()
  const url = new URL(`https://shop.test/collections/lamps${query}`)
  await loadCollectionPage(client, DATA, "en", "en", "/collections/lamps", url)
  return catalog.list.mock.calls[0]?.[0]?.cursor
}

describe("loadCollectionPage cursor", () => {
  it("passes a valid cursor and falls back to the first page for a malformed one", async () => {
    expect(await cursorFor("?page=WyJkZWZhdWx0IiwxLDFd")).toBe("WyJkZWZhdWx0IiwxLDFd")
    expect(await cursorFor("?page=abc")).toBeUndefined()
    expect(await cursorFor("?page=WyJuYW1lIiwiTGFtcCIsMTJd")).toBeUndefined()
    expect(await cursorFor("?page=%20%20")).toBeUndefined()
    expect(await cursorFor(`?page=${"x".repeat(513)}`)).toBeUndefined()
    expect(await cursorFor("")).toBeUndefined()
  })
})

describe("the collection's own order", () => {
  it("applies until the visitor picks another, and is no filter itself", async () => {
    const open = async (query: string) => {
      const { client, catalog } = fakeClient()
      const own = { ...DATA, defaultSort: "newest" } as typeof DATA
      const url = new URL(`https://shop.test/collections/lamps${query}`)
      const page = await loadCollectionPage(client, own, "en", "en", "/collections/lamps", url)
      return [catalog.list.mock.calls[0]?.[0]?.sort, page.filters.sort]
    }
    expect(await open("")).toEqual(["newest", null])
    expect(await open("?sort=newest")).toEqual(["newest", null])
    expect(await open("?sort=price_desc")).toEqual(["price_desc", "price_desc"])
  })
})

describe("loadListing", () => {
  const info = { defaultLang: "en", langs: ["en", "tr"] }

  it("lists the whole catalog without a slug and pages within it", async () => {
    const { client, catalog } = fakeClient()
    catalog.list.mockResolvedValue({ items: [], nextCursor: "next" })
    const url = new URL("https://shop.test/products?sort=name")
    const page = await loadListing(client, undefined, "en", info, "/products", url)

    expect(catalog.list.mock.calls[0]?.[0]).not.toHaveProperty("collection")
    expect(page?.nextPagePath).toBe("/products?sort=name&page=next")
    expect(page?.alternates).toEqual([
      { lang: "en", path: "/products" },
      { lang: "tr", path: "/tr/urunler" },
    ])
  })
})
