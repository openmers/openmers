import { describe, expect, it } from "vitest"
import { prepare } from "../catalog/products/__testing__/facetValuesHarness"
import { createProduct } from "../catalog/products/createProduct"
import { getProductView, reindexProduct, withReferences } from "../catalogIndex"
import { createFieldDefinition } from "../fieldDefinitions"
import {
  createContentEntry,
  createContentType,
  deleteContentEntry,
  deleteContentType,
  listContentEntries,
  listContentTypes,
  updateContentEntry,
} from "./index"

const sizeChart = async (h: Awaited<ReturnType<typeof prepare>>) => {
  const type = await createContentType(h.ctx, { name: "Beden tablosu" })
  await createFieldDefinition(h.ctx, {
    entity: type.id,
    name: "Small",
    type: "integer",
    public: true,
  })
  return type
}

describe("content types and entries", () => {
  it("keeps handles unique and lists newest first in pages", async () => {
    const h = await prepare()
    const { ctx } = h
    const type = await sizeChart(h)
    expect(type).toMatchObject({ handle: "beden-tablosu", entries: 0 })
    await expect(createContentType(ctx, { name: "Beden Tablosu" })).rejects.toMatchObject({
      code: "CONTENT_CONFLICT",
    })
    for (const name of ["One", "Two", "Three"]) {
      await createContentEntry(ctx, { typeId: type.id, name })
    }
    await expect(createContentEntry(ctx, { typeId: type.id, name: "Two" })).rejects.toMatchObject({
      code: "CONTENT_CONFLICT",
    })
    const { db } = ctx.platform
    const first = await listContentEntries(db, { typeId: type.id, limit: 2 })
    expect(first.items.map((entry) => entry.name)).toEqual(["Three", "Two"])
    const rest = await listContentEntries(db, {
      typeId: type.id,
      limit: 2,
      cursor: first.nextCursor ?? undefined,
    })
    expect(rest).toMatchObject({ items: [{ name: "One" }], nextCursor: null })
    const found = await listContentEntries(db, { typeId: type.id, limit: 5, q: "tw" })
    expect(found.items).toHaveLength(1)
  })

  it("checks values and versions on update", async () => {
    const h = await prepare()
    const { ctx } = h
    const type = await sizeChart(h)
    const entry = await createContentEntry(ctx, { typeId: type.id, name: "Shirts" })
    const change = (version: number, small: unknown) =>
      updateContentEntry(ctx, { id: entry.id, version, patch: { customFields: { small } } })
    await expect(change(0, "x")).rejects.toMatchObject({ code: "FIELD_INVALID" })
    expect(await change(0, 36)).toMatchObject({ version: 1, customFields: { small: 36 } })
    await expect(change(0, 37)).rejects.toMatchObject({ code: "CONTENT_CONFLICT" })
  })

  it("keeps a type that is in use", async () => {
    const h = await prepare()
    const { ctx } = h
    const type = await sizeChart(h)
    const entry = await createContentEntry(ctx, { typeId: type.id, name: "Shirts" })
    await expect(deleteContentType(ctx, type.id)).rejects.toMatchObject({ code: "CONTENT_IN_USE" })
    await deleteContentEntry(ctx, entry.id)
    const chart = { entity: "product" as const, name: "Chart", type: "reference" as const }
    await expect(createFieldDefinition(ctx, chart)).rejects.toMatchObject({ code: "FIELD_INVALID" })
    await expect(
      createFieldDefinition(ctx, { ...chart, rules: { to: "cty_none" } }),
    ).rejects.toMatchObject({ code: "FIELD_NOT_FOUND" })
    await createFieldDefinition(ctx, { ...chart, rules: { to: type.id } })
    await expect(deleteContentType(ctx, type.id)).rejects.toMatchObject({ code: "CONTENT_IN_USE" })
    h.conn.prepare("DELETE FROM field_definitions WHERE entity = 'product'").run()
    await deleteContentType(ctx, type.id)
    expect(await listContentTypes(ctx.platform.db)).toEqual([])
    expect(h.conn.prepare("SELECT count(*) FROM field_definitions").pluck().get()).toBe(0)
  })
})

describe("references on a product page", () => {
  it("shows live records in place of their ids", async () => {
    const h = await prepare()
    const { ctx } = h
    const type = await sizeChart(h)
    const define = (name: string, to: string, list = false) =>
      createFieldDefinition(ctx, {
        entity: "product",
        name,
        type: "reference",
        list,
        public: true,
        rules: { to },
      })
    await define("Chart", type.id)
    await define("Goes with", "product", true)
    // entries that point at each other must not loop
    await createFieldDefinition(ctx, {
      entity: type.id,
      name: "Next",
      type: "reference",
      public: true,
      rules: { to: type.id },
    })
    const entry = await createContentEntry(ctx, {
      typeId: type.id,
      name: "Shirts",
      status: "active",
      customFields: { small: 36 },
    })
    await updateContentEntry(ctx, {
      id: entry.id,
      version: 0,
      patch: { customFields: { small: 36, next: entry.id } },
    })
    const product = (name: string, customFields?: Record<string, unknown>) =>
      createProduct(ctx, {
        status: "active",
        translations: [{ lang: "en", name, slug: name.toLowerCase() }],
        variants: [{ sku: name, taxCategoryCode: "standard" }],
        customFields,
      })
    const mug = await product("Mug")
    const hidden = await product("Hidden")
    await expect(product("Bad", { goes_with: ["prod_none"] })).rejects.toMatchObject({
      code: "FIELD_INVALID",
    })
    const shirt = await product("Shirt", {
      chart: entry.id,
      goes_with: [mug.publicId, hidden.publicId],
    })
    for (const { publicId } of [mug, shirt]) await reindexProduct(ctx.platform, publicId)

    const view = async () => {
      const stored = await getProductView(ctx, "shirt")
      return (await withReferences(ctx, stored ?? {})).fields as { key: string; value: unknown }[]
    }
    const [chart, goesWith] = await view()
    expect(chart?.value).toMatchObject([
      { kind: "entry", name: "Shirts", fields: [{ key: "small", value: 36 }, { key: "next" }] },
    ])
    // the product that is not in the shop is left out
    expect(goesWith?.value).toEqual([{ kind: "product", name: "Mug", slug: "mug" }])

    const { version } = (await listContentEntries(ctx.platform.db, { typeId: type.id, limit: 1 }))
      .items[0] as { version: number }
    await updateContentEntry(ctx, { id: entry.id, version, patch: { status: "draft" } })
    expect((await view()).map((field) => field.key)).toEqual(["goes_with"])
  })
})
