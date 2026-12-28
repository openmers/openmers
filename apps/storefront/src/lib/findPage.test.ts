import { readdirSync } from "node:fs"
import { RpcError } from "@openmers/contract/client"
import { isTakenAddress } from "@openmers/contract/shortAddress"
import { describe, expect, it, vi } from "vitest"
import type { ChannelInfo } from "./api"
import { findPage } from "./findPage"
import { requestAddresses } from "./requestHost"
import { buildPath, sectionNames } from "./routes"

const place = vi.hoisted(() => vi.fn())
vi.mock("./api", () => ({ createShopApi: () => ({ catalog: { place } }) }))

const known: Record<string, { kind: string; slug: string }> = {
  "product:mug": { kind: "product", slug: "mug" },
  "product:old-mug": { kind: "product", slug: "mug" },
  "collection:cups": { kind: "collection", slug: "cups" },
  "collection:both": { kind: "collection", slug: "both" },
  "product:both": { kind: "product", slug: "both" },
}
place.mockImplementation(async ({ slug, kind }: { slug: string; kind?: string }) => {
  const found = known[`${kind ?? "product"}:${slug}`] ?? (kind ? null : known[`collection:${slug}`])
  if (!found) throw new RpcError("NOT_FOUND")
  return found
})

const open = (path: string, short: boolean) => {
  const clashes: Record<string, string[]> = short ? { tr: ["both"] } : {}
  const addresses = { short, clashes }
  const info = { defaultLang: "tr", langs: ["tr", "en"], addresses } as unknown as ChannelInfo
  const { pathname, search } = new URL(path, "https://shop.test")
  return requestAddresses.run(addresses, () => findPage({ pathname, search }, info))
}

describe("findPage", () => {
  it("shows products and collections at the short address and leads the long one there", async () => {
    expect(await open("/mug", true)).toEqual({
      page: { lang: "tr", section: "products", slug: "mug" },
    })
    expect(await open("/en/cups", true)).toEqual({
      page: { lang: "en", section: "collections", slug: "cups" },
    })
    expect(await open("/urunler/mug?renk=mavi", true)).toEqual({ redirect: "/mug?renk=mavi" })
    expect(await open("/en/collections/cups", true)).toEqual({ redirect: "/en/cups" })
    // renamed since, in one step
    expect(await open("/urunler/old-mug", true)).toEqual({ redirect: "/mug" })
    expect(await open("/old-mug", true)).toEqual({ redirect: "/mug" })
  })

  it("gives a shared slug to the product and leaves the collection its long address", async () => {
    expect(await open("/both", true)).toMatchObject({ page: { section: "products" } })
    expect(await open("/koleksiyonlar/both", true)).toMatchObject({
      page: { section: "collections", slug: "both" },
    })
  })

  it("leads back when the shop has long addresses", async () => {
    expect(await open("/mug?a=1", false)).toEqual({ redirect: "/urunler/mug?a=1" })
    expect(await open("/en/cups", false)).toEqual({ redirect: "/en/collections/cups" })
    expect(await open("/urunler/mug", false)).toMatchObject({ page: { slug: "mug" } })
  })

  it("knows nothing at an unknown address and asks nothing about files", async () => {
    expect(await open("/nothing", true)).toEqual({ page: null })
    expect(await open("/urunler/nothing", true)).toMatchObject({ page: { slug: "nothing" } })
    place.mockClear()
    expect(await open("/wp-login.php", true)).toEqual({ page: null })
    expect(await open("/", true)).toEqual({ page: { lang: "tr" } })
    expect(await open("/urunler", true)).toEqual({ page: { lang: "tr", section: "products" } })
    expect(place).not.toHaveBeenCalled()
  })
})

describe("the first word of an address", () => {
  it("never goes to a product where the shop has a page of its own", () => {
    const own = new URL("../pages/", import.meta.url)
    const pages = [own, new URL("[lang]/", own)].flatMap((dir) => readdirSync(dir))
    const words = [
      ...Object.values(sectionNames).flatMap((names) => Object.values(names)),
      ...pages.filter((name) => !name.includes("[")).map((name) => name.split(".")[0] as string),
    ]
    expect(words.filter((word) => !isTakenAddress(word))).toEqual([])
    const addresses = { short: true, clashes: {} }
    requestAddresses.run(addresses, () => {
      expect(buildPath({ lang: "tr", section: "products", slug: "sepet" }, "tr")).toBe(
        "/urunler/sepet",
      )
      expect(buildPath({ lang: "tr", section: "pages", slug: "hakkimizda" }, "tr")).toBe(
        "/sayfalar/hakkimizda",
      )
    })
  })
})
