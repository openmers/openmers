import { describe, expect, it } from "vitest"
import { prepare } from "../catalog/products/__testing__/facetValuesHarness"
import { createProduct } from "../catalog/products/createProduct"
import { getProduct } from "../catalog/products/queries/getProduct"
import { updateProduct } from "../catalog/products/updateProduct"
import { updateVariant } from "../catalog/variants/updateVariant"
import { reindexProduct } from "../catalogIndex"
import {
  createFieldDefinition,
  deleteFieldDefinition,
  fieldKeyOf,
  listFieldDefinitions,
  orderFieldDefinitions,
  updateFieldDefinition,
} from "./index"

const shirt = {
  status: "active" as const,
  translations: [{ lang: "en", name: "Shirt", slug: "shirt" }],
  variants: [{ sku: "SH-1", taxCategoryCode: "standard" }],
}

describe("custom field definitions", () => {
  it("makes the key from the name and refuses a second one", async () => {
    const { ctx } = await prepare()
    expect(fieldKeyOf("Garanti süresi (yıl)")).toBe("garanti_suresi_yil")
    const field = await createFieldDefinition(ctx, {
      entity: "product",
      name: "Care guide",
      type: "text",
    })
    expect(field).toMatchObject({ key: "care_guide", list: false, public: false, rules: {} })
    await expect(
      createFieldDefinition(ctx, { entity: "product", name: "Care Guide", type: "url" }),
    ).rejects.toMatchObject({ code: "FIELD_CONFLICT" })
    // another kind of record may use the same key
    await createFieldDefinition(ctx, { entity: "variant", name: "Care guide", type: "text" })
  })

  it("refuses rules the type cannot have", async () => {
    const { ctx } = await prepare()
    const base = { entity: "product" as const, name: "A" }
    for (const bad of [
      { type: "boolean" as const, rules: { min: 1 } },
      { type: "integer" as const, rules: { choices: ["1"] } },
      { type: "integer" as const, rules: { min: 5, max: 1 } },
      { type: "integer" as const, translated: true },
    ]) {
      await expect(createFieldDefinition(ctx, { ...base, ...bad })).rejects.toMatchObject({
        code: "FIELD_INVALID",
      })
    }
  })

  it("orders, changes and deletes", async () => {
    const { ctx, conn } = await prepare()
    const make = (name: string) =>
      createFieldDefinition(ctx, { entity: "product", name, type: "text" })
    const [a, b, c] = [await make("A"), await make("B"), await make("C")]
    await orderFieldDefinitions(ctx, "product", [c.id, a.id])
    const keys = async () =>
      (await listFieldDefinitions(ctx.platform.db, ["product"])).map((field) => field.key)
    expect(await keys()).toEqual(["c", "a", "b"])
    expect(await updateFieldDefinition(ctx, b.id, { name: "Bee", public: true })).toMatchObject({
      key: "b",
      name: "Bee",
      public: true,
    })
    await deleteFieldDefinition(ctx, a.id)
    expect(await keys()).toEqual(["c", "b"])
    await expect(deleteFieldDefinition(ctx, a.id)).rejects.toMatchObject({
      code: "FIELD_NOT_FOUND",
    })
    const audits = conn
      .prepare("SELECT count(*) FROM audit_log WHERE action LIKE 'fields:%'")
      .pluck()
      .get()
    expect(audits).toBe(6)
  })
})

describe("custom fields of products and variants", () => {
  it("checks values on every write and shows public ones in the shop", async () => {
    const { ctx, conn } = await prepare()
    const define = (input: Omit<Parameters<typeof createFieldDefinition>[1], "public">) =>
      createFieldDefinition(ctx, { ...input, public: true })
    await define({
      entity: "product",
      name: "Material",
      type: "text",
      translated: true,
      labels: { tr: "Malzeme" },
    })
    await define({ entity: "variant", name: "Net weight", type: "weight" })
    await createFieldDefinition(ctx, { entity: "product", name: "Supplier note", type: "text" })

    await expect(
      createProduct(ctx, { ...shirt, customFields: { material: "Cotton" } }),
    ).rejects.toMatchObject({ code: "FIELD_INVALID" })
    const created = await createProduct(ctx, {
      ...shirt,
      customFields: { material: { en: " Cotton " }, supplier_note: "cheap", erp_id: 7 },
    })
    const stored = await getProduct(ctx, created.publicId)
    // a key nobody defined is an integration's own data
    expect(stored?.customFields).toEqual({
      material: { en: "Cotton" },
      supplier_note: "cheap",
      erp_id: 7,
    })

    const variant = stored?.variants[0]
    if (!variant) throw new Error("no variant")
    const change = (customFields: Record<string, unknown>) =>
      updateVariant(ctx, {
        publicId: variant.publicId,
        productPublicId: created.publicId,
        version: variant.version,
        patch: { customFields },
      })
    await expect(change({ net_weight: 5 })).rejects.toMatchObject({ code: "FIELD_INVALID" })
    await change({ net_weight: { value: 250, unit: "g" } })

    const view = async () => {
      await reindexProduct(ctx.platform, created.publicId)
      const data = conn.prepare("SELECT data FROM product_view WHERE lang = 'en'").pluck().get()
      return JSON.parse(data as string)
    }
    const shown = await view()
    expect(shown.fields).toEqual([
      { key: "material", name: "Material", type: "text", value: "Cotton" },
    ])
    expect(shown.variants[0].fields).toEqual([
      { key: "net_weight", name: "Net weight", type: "weight", value: { value: 250, unit: "g" } },
    ])

    await updateProduct(ctx, {
      publicId: created.publicId,
      version: created.version,
      patch: { customFields: { material: null } },
    })
    expect((await getProduct(ctx, created.publicId))?.customFields).toEqual({})
    expect(await view()).not.toHaveProperty("fields")
  })
})
