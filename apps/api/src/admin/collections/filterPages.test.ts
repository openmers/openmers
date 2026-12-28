import {
  createCollection,
  createFacet,
  createFacetValue,
  listFilterPages,
  reindexProduct,
  setCollectionProducts,
  updateProduct,
} from "@openmers/core"
import { expect, it } from "vitest"
import { harness } from "../../shop/catalog/catalogHarness"

const NOW = 1_700_000_000_000

it("counts the products of every filter and finds the page that stands for it", async () => {
  const h = await harness()
  const ctx = {
    platform: h.platform,
    channel: h.channel,
    actor: { type: "admin" as const, id: 1, permissions: new Set(["products:write"]) },
    now: NOW,
    requestId: "req_filter_pages",
    lang: "en",
  }
  for (const [code, hidden] of [
    ["fuel", false],
    ["season", true],
  ] as const) {
    await createFacet(ctx, { code, private: hidden, translations: [{ lang: "en", name: code }] })
    const translations = [{ lang: "en", name: `${code} value` }]
    await createFacetValue(ctx, { facetCode: code, code: "one", translations })
  }
  const [row] = h.platform.db.all<{ version: number }>(
    `SELECT version FROM products WHERE public_id = '${h.product}'`,
  ) as unknown as { version: number }[]
  await updateProduct(ctx, {
    publicId: h.product,
    version: row?.version ?? 0,
    patch: {},
    facetValues: [
      { facetCode: "fuel", code: "one" },
      { facetCode: "season", code: "one" },
    ],
  })
  const top = await createCollection(ctx, { translations: [{ lang: "en", name: "Stoves" }] })
  await setCollectionProducts(ctx, { publicId: top.publicId, productPublicIds: [h.product] })
  await reindexProduct(h.platform, h.product, NOW)

  const item = { facetCode: "fuel", facetName: "fuel", code: "one", productCount: 1 }
  // a private facet is no filter, so it gets no page
  expect(await listFilterPages(ctx, top.publicId)).toEqual({
    canAdd: true,
    items: [{ ...item, names: { en: "fuel value" }, page: null }],
  })
  const rule = { match: "all" as const, values: [{ facetCode: "fuel", code: "one" }] }
  const second = await createCollection(ctx, {
    parentId: top.publicId,
    translations: [{ lang: "en", name: "Wood stoves" }],
    rule,
  })
  expect((await listFilterPages(ctx, top.publicId))?.items[0]?.page).toEqual({
    publicId: second.publicId,
    name: "Wood stoves",
  })
  const third = await createCollection(ctx, {
    parentId: second.publicId,
    translations: [{ lang: "en", name: "Lowest" }],
  })
  expect(await listFilterPages(ctx, third.publicId)).toEqual({ canAdd: false, items: [] })
  expect(await listFilterPages(ctx, "col_none")).toBeNull()
})
