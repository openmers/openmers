import { describe, expect, it } from "vitest"
import { prepare } from "../catalog/products/__testing__/facetValuesHarness"
import { createProduct } from "../catalog/products/createProduct"
import { duplicateProduct } from "../catalog/products/duplicateProduct"
import { getProduct } from "../catalog/products/queries/getProduct"
import { updateProduct } from "../catalog/products/updateProduct"
import { updateVariant } from "../catalog/variants/updateVariant"
import { reindexProduct, withReferences } from "../catalogIndex"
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
      { type: "measurement" as const },
      { type: "id" as const, list: true },
      { type: "integer" as const, rules: { fewest: 2 } },
      { type: "text" as const, rules: { pattern: "(a+)+" } },
      { type: "reference" as const, rules: { to: "page", files: "image" as const } },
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

  it("keeps an id to one product, and a copy starts without it", async () => {
    const { ctx } = await prepare()
    await createFieldDefinition(ctx, { entity: "product", name: "Erp", type: "id" })
    const one = await createProduct(ctx, { ...shirt, customFields: { erp: "A1", other: 1 } })
    const second = (erp: string) =>
      createProduct(ctx, {
        ...shirt,
        translations: [{ lang: "en", name: "Cap", slug: "cap" }],
        variants: [{ sku: "CAP", taxCategoryCode: "standard" }],
        customFields: { erp },
      })
    await expect(second("A1")).rejects.toMatchObject({ code: "FIELD_INVALID" })
    const two = await second("A2")
    const change = (erp: string) =>
      updateProduct(ctx, {
        publicId: two.publicId,
        version: two.version,
        patch: { customFields: { erp } },
      })
    await expect(change("A1")).rejects.toMatchObject({ code: "FIELD_INVALID" })
    // its own value is not in its way
    await change("A2")
    const copy = await duplicateProduct(ctx, { publicId: one.publicId })
    expect((await getProduct(ctx, copy.publicId))?.customFields).toEqual({ other: 1 })
  })

  it("points at records of several kinds and keeps customers out of the shop", async () => {
    const { ctx, conn } = await prepare()
    const define = (name: string, to: string) =>
      createFieldDefinition(ctx, {
        entity: "product",
        name,
        type: "reference",
        list: to === "mixed",
        public: true,
        rules: { to },
      })
    await define("See also", "mixed")
    expect((await define("Maker", "customer")).public).toBe(false)
    const first = await createProduct(ctx, shirt)
    const variant = (await getProduct(ctx, first.publicId))?.variants[0]?.publicId ?? ""
    conn
      .prepare(
        "INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at) VALUES ('cus_1', 'a@b.co', 'a@b.co', 'admin', 1, 1)",
      )
      .run()
    const save = (see_also: string[]) =>
      updateProduct(ctx, {
        publicId: first.publicId,
        version: first.version,
        patch: { customFields: { see_also, maker: "cus_1" } },
      })
    for (const bad of ["prod_none", "cus_1"]) {
      await expect(save([variant, bad])).rejects.toMatchObject({ code: "FIELD_INVALID" })
    }
    await save([variant, first.publicId])
    await reindexProduct(ctx.platform, first.publicId)
    const data = conn.prepare("SELECT data FROM product_view WHERE lang = 'en'").pluck().get()
    const view = await withReferences({ ...ctx, lang: "en" } as never, JSON.parse(data as string))
    expect(view.fields).toMatchObject([
      {
        key: "see_also",
        value: [
          { kind: "variant", name: "Shirt", slug: "shirt", sku: "SH-1" },
          { kind: "product", slug: "shirt" },
        ],
      },
    ])
  })
})
