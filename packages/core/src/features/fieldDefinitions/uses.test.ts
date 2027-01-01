import { expect, it } from "vitest"
import { prepare } from "../catalog/products/__testing__/facetValuesHarness"
import { createProduct } from "../catalog/products/createProduct"
import { listProducts } from "../catalog/products/queries/listProducts"
import { updateProduct } from "../catalog/products/updateProduct"
import { reindexProduct } from "../catalogIndex"
import {
  createCollection,
  deleteCollection,
  getCollection,
  syncRuleMemberships,
} from "../collections"
import {
  createFieldDefinition,
  deleteFieldDefinition,
  type FieldCondition,
  updateFieldDefinition,
} from "./index"

type Ctx = Awaited<ReturnType<typeof prepare>>["ctx"]

async function product(
  ctx: Ctx,
  name: string,
  input: { own?: object; variant?: object; productType?: string },
) {
  const { publicId } = await createProduct(ctx, {
    status: "active",
    translations: [{ lang: "en", name, slug: name.toLowerCase() }],
    variants: [
      {
        sku: name,
        taxCategoryCode: "standard",
        customFields: input.variant as Record<string, unknown>,
      },
    ],
    productType: input.productType,
    customFields: input.own as Record<string, unknown>,
  })
  return publicId
}

it("filters the product list by fields that allow it", async () => {
  const { ctx } = await prepare()
  const rules = { filter: true }
  const field = { entity: "product" as const, rules }
  await createFieldDefinition(ctx, { ...field, name: "Origin", type: "text", translated: true })
  await createFieldDefinition(ctx, { ...field, name: "Notes", type: "text", list: true })
  await createFieldDefinition(ctx, { ...field, name: "Score", type: "decimal" })
  await createFieldDefinition(ctx, { ...field, name: "Organic", type: "boolean" })
  await createFieldDefinition(ctx, { ...field, entity: "variant", name: "Picked", type: "date" })
  await createFieldDefinition(ctx, { entity: "product", name: "Shelf", type: "text" })
  await product(ctx, "Kenya", {
    own: {
      origin: { en: "Kenya", tr: "Kenya dağları" },
      notes: ["Plum", "Tea"],
      score: 9,
      organic: true,
    },
    variant: { picked: "2027-01-20" },
  })
  await product(ctx, "Brazil", {
    own: { origin: { en: "Brazil" }, notes: ["Nut"], score: 10.5, organic: false },
    variant: { picked: "2026-12-01" },
  })
  await product(ctx, "Plain", {})
  const names = async (...fields: FieldCondition[]) =>
    (await listProducts(ctx, { fields })).items.map(({ name }) => name).sort()
  expect(await names({ field: "product:origin", op: "contains", value: "dağları" })).toEqual([
    "Kenya",
  ])
  expect(await names({ field: "product:notes", op: "is", value: "tea" })).toEqual(["Kenya"])
  expect(await names({ field: "product:notes", op: "is_not", value: "tea" })).toEqual([
    "Brazil",
    "Plain",
  ])
  expect(await names({ field: "product:score", op: "more_than", value: "9.5" })).toEqual(["Brazil"])
  expect(await names({ field: "product:score", op: "is", value: "9.0" })).toEqual(["Kenya"])
  expect(await names({ field: "product:organic", op: "is", value: "false" })).toEqual(["Brazil"])
  expect(await names({ field: "variant:picked", op: "less_than", value: "2027-01-01" })).toEqual([
    "Brazil",
  ])
  expect(
    await names(
      { field: "product:score", op: "less_than", value: "20" },
      { field: "product:origin", op: "starts_with", value: "ken" },
    ),
  ).toEqual(["Kenya"])
  for (const bad of [
    { field: "product:shelf", op: "is", value: "A" },
    { field: "product:score", op: "contains", value: "1" },
    { field: "product:score", op: "is", value: "many" },
  ] as const) {
    await expect(names(bad)).rejects.toMatchObject({ code: "FIELD_INVALID" })
  }
})

it("gathers a collection by a field, and keeps the field while it does", async () => {
  const { ctx } = await prepare()
  const field = await createFieldDefinition(ctx, {
    entity: "product",
    name: "Fabric",
    type: "text",
    rules: { choices: ["Cotton", "Wool"], condition: true },
  })
  const cotton = await product(ctx, "Tee", { own: { fabric: "Cotton" } })
  const wool = await product(ctx, "Hat", { own: { fabric: "Wool" } })
  const collect = (value: string) =>
    createCollection(ctx, {
      translations: [{ lang: "en", name: "Soft" }],
      rule: {
        match: "all",
        values: [],
        conditions: [{ field: "product:fabric", op: "is", value }],
      },
    })
  await expect(collect("Silk")).rejects.toMatchObject({ code: "FIELD_INVALID" })
  const { publicId } = await collect("Cotton")
  const members = async () => {
    for (const id of [cotton, wool]) await syncRuleMemberships(ctx.platform, id)
    return (await getCollection(ctx, publicId))?.productPublicIds
  }
  expect(await members()).toEqual([cotton])
  await updateProduct(ctx, {
    publicId: wool,
    version: 0,
    patch: { customFields: { fabric: "Cotton" } },
  })
  expect((await members())?.sort()).toEqual([cotton, wool].sort())

  const conflict = { code: "FIELD_CONFLICT", message: expect.stringContaining("Soft") }
  await expect(deleteFieldDefinition(ctx, field.id)).rejects.toMatchObject(conflict)
  const off = { rules: { choices: ["Cotton", "Wool"] } }
  await expect(updateFieldDefinition(ctx, field.id, off)).rejects.toMatchObject(conflict)
  await deleteCollection(ctx, { publicId, version: 0 })
  await deleteFieldDefinition(ctx, field.id)
})

it("shows a field in the shop only on products of its categories", async () => {
  const { ctx, conn } = await prepare()
  await createFieldDefinition(ctx, {
    entity: "product",
    name: "Roast",
    type: "text",
    public: true,
    rules: { categories: ["Coffee", " Coffee "] },
  })
  const own = { roast: "Dark" }
  const shown = async (id: string) => {
    await reindexProduct(ctx.platform, id)
    const [row] = conn
      .prepare(
        "SELECT v.data FROM product_view v JOIN products p ON p.id = v.product_id WHERE p.public_id = ?",
      )
      .all(id) as { data: string }[]
    return JSON.parse(row?.data ?? "{}").fields?.length ?? 0
  }
  expect(await shown(await product(ctx, "Beans", { own, productType: "Coffee > Beans" }))).toBe(1)
  expect(await shown(await product(ctx, "Cup", { own, productType: "Mug" }))).toBe(0)
})

it("refuses a use the field cannot have", async () => {
  const { ctx } = await prepare()
  const name = "A"
  for (const bad of [
    { entity: "customer" as const, type: "text" as const, rules: { filter: true } },
    { entity: "page" as const, type: "text" as const, rules: { categories: ["Coffee"] } },
    { entity: "product" as const, type: "json" as const, rules: { filter: true } },
    { entity: "product" as const, type: "text" as const, list: true, rules: { condition: true } },
  ]) {
    await expect(createFieldDefinition(ctx, { ...bad, name })).rejects.toMatchObject({
      code: "FIELD_INVALID",
    })
  }
})
