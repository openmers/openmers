import {
  catalogIndexHandlers,
  createProduct,
  deleteProduct,
  getProduct,
  getProductView,
  listFiltered,
  reindexProduct,
  removeVariant,
  runOutboxOnce,
  search,
  updateProduct,
} from "@openmers/core"
import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { catalogCtx, NOW } from "../catalog/helpers"
import { seedCatalog } from "./helpers"

describeOnTargets("catalog read model: reindex job", (getDb) => {
  it("writes every (channel, language) row and leaves no stale FTS row after a rewrite", async () => {
    const s = await seedCatalog(getDb())
    const lamp = await s.product("lamp", { en: "Lamp", tr: "Işık" }, ["L-1", "L-2"])
    await s.reindex(lamp)
    expect(s.count("catalog_index")).toBe(4)
    expect(s.count("catalog_fts")).toBe(2)
    expect(s.count("product_view")).toBe(2)

    const [first] = s.variantIds(lamp)
    const ctx = catalogCtx(s.p, s.channel)
    const variant = (await getProduct(ctx, lamp))?.variants[0]
    await removeVariant(ctx, {
      publicId: variant?.publicId ?? "",
      productPublicId: lamp,
      version: variant?.version ?? 0,
    })
    await s.reindex(lamp)
    expect(s.count("catalog_index")).toBe(2)
    expect(s.count("catalog_index WHERE variant_id = ?", first)).toBe(0)
    expect(s.count("catalog_fts WHERE rowid NOT IN (SELECT rowid FROM catalog_index)")).toBe(0)
    expect(s.count("catalog_fts")).toBe(2)
  })

  it("a failing write keeps the previous rows (single atomic)", async () => {
    const s = await seedCatalog(getDb())
    const lamp = await s.product("lamp", { en: "Lamp" }, ["L-1"])
    await s.reindex(lamp)
    await updateProduct(catalogCtx(s.p, s.channel), {
      publicId: lamp,
      version: 0,
      translations: [{ lang: "en", name: "Desk lamp", slug: "lamp" }],
      patch: {},
    })
    const broken = {
      ...s.p,
      atomic: (stmts: Parameters<typeof s.p.atomic>[0]) =>
        s.p.atomic([...stmts, { sql: "INSERT INTO no_such_table VALUES (1)", params: [] }]),
    }
    await expect(reindexProduct(broken, lamp)).rejects.toThrow(/no such table/)
    expect(s.count("catalog_index WHERE name = 'Lamp'")).toBe(2) // en, and tr borrowing it
    expect(s.count("catalog_fts")).toBe(2)
  })

  it("reindex is deduplicated in the outbox and registered as its handler", async () => {
    const s = await seedCatalog(getDb())
    const lamp = await s.product("lamp", { en: "Lamp" }, ["L-1"])
    await updateProduct(catalogCtx(s.p, s.channel), {
      publicId: lamp,
      version: 0,
      patch: { robots: "noindex" },
    })
    expect(s.count("outbox WHERE status = 'pending' AND dedupe_key = ?", `product:${lamp}`)).toBe(1)
    const counters = await runOutboxOnce(s.p, catalogIndexHandlers, { now: NOW + 1 })
    expect(counters).toMatchObject({ claimed: 1, sent: 1, failed: 0 })
    expect(s.count("catalog_index WHERE product_public_id = ?", lamp)).toBe(2)
  })

  it("deleted and other-channel products never appear", async () => {
    const s = await seedCatalog(getDb())
    const lamp = await s.product("lamp", { en: "Lamp" }, ["L-1"])
    const desk = await s.product("desk", { en: "Desk" }, ["D-1"])
    await s.reindex(lamp, desk)
    expect((await listFiltered(s.read("en", s.other))).items).toEqual([])
    expect(await getProductView(s.read("en", s.other), "lamp")).toBeNull()

    await deleteProduct(catalogCtx(s.p, s.channel), { publicId: lamp, version: 0 })
    await s.reindex(lamp)
    const items = (await listFiltered(s.read())).items.map((i) => i.product)
    expect(items).toEqual([desk])
    expect(await getProductView(s.read(), "lamp")).toBeNull()
    expect((await search(s.read(), { q: "lamp" })).items).toEqual([])
    expect(s.count("catalog_fts")).toBe(2)
  })

  it("deleting a product and running the outbox removes its FTS, index and view rows", async () => {
    const s = await seedCatalog(getDb())
    const lamp = await s.product("lamp", { en: "Lamp", tr: "Işık" }, ["L-1", "L-2"])
    const desk = await s.product("desk", { en: "Desk" }, ["D-1"])
    s.tag(lamp, s.facetValue("brand", "acme"))
    await s.reindex(lamp, desk)
    const variants = s.variantIds(lamp)
    const byVariant = `variant_id IN (${variants.map(() => "?").join(",")})`
    const ftsOfLamp = `catalog_fts WHERE rowid IN (SELECT rowid FROM catalog_index WHERE product_public_id = ?)`
    expect(s.count(ftsOfLamp, lamp)).toBe(2)
    expect(s.count(`catalog_index_facets WHERE ${byVariant}`, ...variants)).toBeGreaterThan(0)
    const ftsBefore = s.count("catalog_fts")

    await deleteProduct(catalogCtx(s.p, s.channel), { publicId: lamp, version: 0 })
    const counters = await runOutboxOnce(s.p, catalogIndexHandlers, { now: NOW + 1 })
    // the pending create jobs of both products run in the same batch
    expect(counters).toMatchObject({ failed: 0 })
    expect(s.count("outbox WHERE status = 'pending'")).toBe(0)

    expect(s.count("catalog_index WHERE product_public_id = ?", lamp)).toBe(0)
    expect(s.count(`catalog_index_facets WHERE ${byVariant}`, ...variants)).toBe(0)
    expect(s.count(`catalog_index_collections WHERE ${byVariant}`, ...variants)).toBe(0)
    expect(
      s.count(
        "product_view WHERE product_id = (SELECT id FROM products WHERE public_id = ?)",
        lamp,
      ),
    ).toBe(0)
    expect(s.count("catalog_fts")).toBe(ftsBefore - 2)
    expect(s.count("catalog_fts WHERE rowid NOT IN (SELECT rowid FROM catalog_index)")).toBe(0)
    expect(s.count("catalog_index WHERE product_public_id = ?", desk)).toBe(2)
  })

  it("rewriting one product's translations leaves other products' translations intact", async () => {
    const s = await seedCatalog(getDb())
    const lamp = await s.product("lamp", { en: "Lamp" }, ["L-1"])
    const desk = await s.product("desk", { en: "Desk", tr: "Masa" }, ["D-1"])
    await updateProduct(catalogCtx(s.p, s.channel), {
      publicId: lamp,
      version: 0,
      translations: [{ lang: "en", name: "Desk lamp", slug: "lamp" }],
      patch: {},
    })
    const ofDesk =
      "product_translations WHERE product_id = (SELECT id FROM products WHERE public_id = ?)"
    expect(s.count(ofDesk, desk)).toBe(2)
    expect(s.count("product_variants WHERE deleted_at IS NULL")).toBe(2)
  })

  it("private facets never reach the match table, the row or the product view", async () => {
    const s = await seedCatalog(getDb())
    const lamp = await s.product("lamp", { en: "Lamp" }, ["L-1"])
    const brand = s.facetValue("brand", "acme")
    const supplier = s.facetValue("supplier", "secret-co", true)
    s.tag(lamp, brand)
    s.tag(lamp, supplier)
    await s.reindex(lamp)
    expect(s.count("catalog_index_facets WHERE facet_value_id = ?", brand)).toBe(1)
    expect(s.count("catalog_index_facets WHERE facet_value_id = ?", supplier)).toBe(0)
    expect(s.count("catalog_index WHERE facet_value_ids LIKE ?", `%${supplier}%`)).toBe(0)
    expect(JSON.stringify(await getProductView(s.read(), "lamp"))).not.toContain("secret")
    expect((await listFiltered(s.read(), { facets: ["supplier:secret-co"] })).items).toEqual([])
  })
  it("saves and indexes the largest product in many languages within one D1 batch", async () => {
    const conn = getDb()
    const s = await seedCatalog(conn)
    const langs = ["en", "tr", "de", "fr", "es", "it", "pt", "nl", "pl", "sv", "da", "fi"]
    conn.prepare("UPDATE channels SET langs = ?").run(JSON.stringify(langs))
    const facetIds = Array.from({ length: 8 }, (_, i) => s.facetValue("tag", `t${i}`))
    const codes = (name: string, count: number) =>
      Array.from({ length: count }, (_, i) => ({ code: `${name}${i}`, name: `${name} ${i}` }))
    const options = [
      { code: "size", name: "Size", values: codes("s", 10) },
      { code: "color", name: "Color", values: codes("c", 10) },
      { code: "fabric", name: "Fabric", values: codes("f", 5) },
    ]
    const variants = Array.from({ length: 500 }, (_, i) => ({
      sku: `BIG-${i}`,
      taxCategoryCode: "standard",
      optionValues: [
        { option: "size", value: `s${i % 10}` },
        { option: "color", value: `c${Math.floor(i / 10) % 10}` },
        { option: "fabric", value: `f${Math.floor(i / 100)}` },
      ],
      facetValues: facetIds.map((_, f) => ({ facetCode: "tag", code: `t${f}` })),
    }))
    const { publicId } = await createProduct(catalogCtx(s.p, s.channel), {
      status: "active",
      translations: langs.map((lang) => ({ lang, name: `Shirt ${lang}`, slug: `shirt-${lang}` })),
      options,
      variants,
    })
    expect(s.count("variant_option_values")).toBe(1500)
    expect(s.count("variant_facet_values")).toBe(4000)
    expect(s.count("option_value_translations")).toBe(25 * langs.length)
    await s.reindex(publicId)
    expect(s.count("catalog_index WHERE channel_id = ?", s.channel.id)).toBe(500 * langs.length)
    expect(s.count("catalog_index WHERE json_array_length(facet_value_ids) = 8")).toBe(
      s.count("catalog_index"),
    )
  }, 60_000)
})
