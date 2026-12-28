import {
  createCollection,
  createFacet,
  createFacetValue,
  getShopCollection,
  resolveCollectionSlug,
  setCollectionChannels,
  updateCollection,
} from "@openmers/core"
import { describe, expect, it } from "vitest"
import { harness } from "./catalogHarness"

const NOW = 1_700_000_000_000

type Harness = Awaited<ReturnType<typeof harness>>

function adminCtx(h: Harness) {
  return {
    platform: h.platform,
    channel: h.channel,
    actor: { type: "admin" as const, id: 1, permissions: new Set<string>(["products:write"]) },
    now: NOW,
    requestId: "req_collection",
    lang: "en",
  }
}

describe("shop catalog collection", () => {
  it("reads a collection per language with default-language fallback and 404 otherwise", async () => {
    const h = await harness()
    const created = await createCollection(adminCtx(h), {
      translations: [
        { lang: "en", name: "Summer", slug: "summer" },
        { lang: "tr", name: "Yaz", slug: "yaz" },
      ],
    })

    const en = await h.call("collection", { slug: "summer" })
    expect(en.status).toBe(200)
    expect(en.json).toMatchObject({
      publicId: created.publicId,
      name: "Summer",
      slug: "summer",
      parent: null,
      children: [],
    })
    expect(en.json.alternates).toEqual([
      { lang: "en", slug: "summer" },
      { lang: "tr", slug: "yaz" },
    ])

    const tr = await h.get("collection?slug=yaz", { "x-openmers-lang": "tr" })
    expect(tr.status).toBe(200)
    expect(((await tr.json()) as { name: string }).name).toBe("Yaz")

    // Only an English translation exists: a Turkish URL still renders it (fallback).
    await createCollection(adminCtx(h), {
      translations: [{ lang: "en", name: "Autumn", slug: "autumn" }],
    })
    const fallback = await h.get("collection?slug=autumn", { "x-openmers-lang": "tr" })
    expect(fallback.status).toBe(200)
    expect(((await fallback.json()) as { name: string }).name).toBe("Autumn")

    expect((await h.call("collection", { slug: "nope" })).status).toBe(404)
  })

  it("hides a collection that is not linked to the current channel", async () => {
    const h = await harness()
    const created = await createCollection(adminCtx(h), {
      translations: [{ lang: "en", name: "Summer", slug: "summer" }],
    })

    const other = await getShopCollection(
      { platform: h.platform, channel: { ...h.channel, id: 999 }, lang: "en" },
      "summer",
    )
    expect(other).toBeNull()

    await setCollectionChannels(adminCtx(h), { publicId: created.publicId, channelIds: [] })
    expect((await h.call("collection", { slug: "summer" })).status).toBe(404)
  })

  it("resolves a renamed collection slug and purges the listing cache", async () => {
    const h = await harness()
    const created = await createCollection(adminCtx(h), {
      translations: [{ lang: "en", name: "Style", slug: "style" }],
    })

    const purged: string[][] = []
    h.platform.purge = async (tags: readonly string[]) => {
      purged.push([...tags])
    }
    await updateCollection(adminCtx(h), {
      publicId: created.publicId,
      version: 0,
      translations: [{ lang: "en", name: "Style", slug: "new-style" }],
      patch: {},
    })
    expect(purged.some((tags) => tags.includes("catalog"))).toBe(true)

    expect(
      await resolveCollectionSlug(
        { platform: h.platform, channel: h.channel, lang: "en" },
        "style",
      ),
    ).toEqual({ slug: "new-style" })
    const resolved = await h.call("resolveSlug", { slug: "style", kind: "collection" })
    expect(resolved.status).toBe(200)
    expect(resolved.json).toEqual({ slug: "new-style" })

    // A product lookup must not see a collection history row.
    expect((await h.call("resolveSlug", { slug: "style" })).status).toBe(404)
  })

  it("names the filter a child collection stands for, and only then", async () => {
    const h = await harness()
    await createFacet(adminCtx(h), {
      code: "fuel",
      translations: [{ lang: "en", name: "Fuel" }],
    })
    for (const code of ["wood", "gas"]) {
      const translations = [{ lang: "en", name: code }]
      await createFacetValue(adminCtx(h), { facetCode: "fuel", code, translations })
    }
    const parent = await createCollection(adminCtx(h), {
      translations: [{ lang: "en", name: "Stoves", slug: "stoves" }],
    })
    const child = (slug: string, more: object) =>
      createCollection(adminCtx(h), {
        parentId: parent.publicId,
        translations: [{ lang: "en", name: slug, slug }],
        ...more,
      })
    const wood = { facetCode: "fuel", code: "wood" }
    const gas = { facetCode: "fuel", code: "gas" }
    await child("wood-stoves", { rule: { match: "all", values: [wood] } })
    await child("either", { rule: { match: "any", values: [wood, gas] } })
    await child("alone", { rule: { match: "all", values: [gas] }, inheritFilters: false })
    await child("hidden", { rule: { match: "all", values: [gas] }, robots: "noindex" })
    await child("by-hand", {})

    const { json } = await h.call("collection", { slug: "stoves" })
    expect(
      (json.children as { slug: string; facets: string[] }[]).map((c) => [c.slug, c.facets]),
    ).toEqual([
      ["wood-stoves", ["fuel:wood"]],
      ["either", []],
      ["alone", []],
      ["hidden", []],
      ["by-hand", []],
    ])
  })
})
