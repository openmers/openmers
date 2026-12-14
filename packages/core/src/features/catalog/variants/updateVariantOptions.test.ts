import { describe, expect, it } from "vitest"
import { prepare } from "../products/__testing__/facetValuesHarness"
import { createProduct } from "../products/createProduct"
import { getProduct } from "../products/queries/getProduct"
import { addVariant } from "./addVariant"
import { updateVariant } from "./updateVariant"

const size = (code: string) => ({ code, name: code.toUpperCase() })

async function seeded() {
  const h = await prepare()
  const created = await createProduct(h.ctx, {
    translations: [{ lang: "en", name: "Shirt", slug: "shirt" }],
    options: [
      { code: "size", name: "Size", values: [size("s"), size("m"), size("l")] },
      { code: "color", name: "Color", values: [size("red"), size("blue")] },
    ],
    variants: [
      {
        sku: "SH-1",
        taxCategoryCode: "standard",
        optionValues: [
          { option: "size", value: "s" },
          { option: "color", value: "red" },
        ],
      },
      {
        sku: "SH-2",
        taxCategoryCode: "standard",
        optionValues: [
          { option: "size", value: "m" },
          { option: "color", value: "red" },
        ],
      },
    ],
  })
  const detail = await getProduct(h.ctx, created.publicId)
  const [first] = detail?.variants ?? []
  if (!first) throw new Error("no variant")
  const update = (optionValues: Array<{ option: string; value: string }>, version = 0) =>
    updateVariant(h.ctx, {
      publicId: first.publicId,
      productPublicId: created.publicId,
      version,
      patch: { optionValues },
    })
  return { h, productId: created.publicId, variantId: first.publicId, update }
}

describe("updateVariant option values", () => {
  it("replaces the combination and bumps the version", async () => {
    const { h, productId, variantId, update } = await seeded()
    const result = await update([
      { option: "color", value: "blue" },
      { option: "size", value: "l" },
    ])
    expect(result.version).toBe(1)
    const variant = (await getProduct(h.ctx, productId))?.variants.find(
      (row) => row.publicId === variantId,
    )
    expect(
      [...(variant?.optionValues ?? [])].sort((a, b) => a.option.localeCompare(b.option)),
    ).toEqual([
      { option: "color", value: "blue" },
      { option: "size", value: "l" },
    ])
  })

  it("rejects a duplicate combination, an unknown value and a missing option", async () => {
    const { update } = await seeded()
    await expect(
      update([
        { option: "size", value: "m" },
        { option: "color", value: "red" },
      ]),
    ).rejects.toMatchObject({
      code: "INVALID_INPUT",
      message: expect.stringContaining("duplicate"),
    })
    await expect(
      update([
        { option: "size", value: "xl" },
        { option: "color", value: "red" },
      ]),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(update([{ option: "size", value: "l" }])).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
  })

  it("lets only one of two concurrent updates take the same combination", async () => {
    const { h, productId } = await seeded()
    const variants = (await getProduct(h.ctx, productId))?.variants ?? []
    const results = await Promise.allSettled(
      variants.map((variant) =>
        updateVariant(h.ctx, {
          publicId: variant.publicId,
          productPublicId: productId,
          version: 0,
          patch: {
            optionValues: [
              { option: "size", value: "l" },
              { option: "color", value: "blue" },
            ],
          },
        }),
      ),
    )
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"])
    const taken = (await getProduct(h.ctx, productId))?.variants.filter((variant) =>
      variant.optionValues.some((entry) => entry.value === "l"),
    )
    expect(taken).toHaveLength(1)
  })

  it("refuses to add a variant with a taken or incomplete combination, also concurrently", async () => {
    const { h, productId } = await seeded()
    const add = (sku: string, size: string, color?: string) =>
      addVariant(h.ctx, {
        productPublicId: productId,
        variant: {
          sku,
          taxCategoryCode: "standard",
          optionValues: [
            { option: "size", value: size },
            ...(color ? [{ option: "color", value: color }] : []),
          ],
        },
      })
    await expect(add("SH-3", "s", "red")).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(add("SH-3", "l")).rejects.toMatchObject({ code: "INVALID_INPUT" })
    const results = await Promise.allSettled([add("SH-4", "l", "blue"), add("SH-5", "l", "blue")])
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"])
    expect((await getProduct(h.ctx, productId))?.variants).toHaveLength(3)
  })

  it("keeps its own combination when re-saved", async () => {
    const { update } = await seeded()
    await expect(
      update([
        { option: "size", value: "s" },
        { option: "color", value: "red" },
      ]),
    ).resolves.toMatchObject({ version: 1 })
  })
})
