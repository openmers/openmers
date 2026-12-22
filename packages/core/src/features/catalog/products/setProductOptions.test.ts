import { describe, expect, it } from "vitest"
import { removeVariant } from "../variants/removeVariant"
import { NOW, prepare } from "./__testing__/facetValuesHarness"
import { createProduct } from "./createProduct"
import { getProduct } from "./queries/getProduct"
import { setProductOptions } from "./setProductOptions"

const option = (name: string, ...values: string[]) => ({
  code: name.toLowerCase(),
  name,
  values: values.map((value) => ({ code: value.toLowerCase(), name: value })),
})

async function shirt() {
  const h = await prepare()
  const { publicId } = await createProduct(h.ctx, {
    translations: [
      { lang: "en", name: "Shirt" },
      { lang: "tr", name: "Gömlek" },
    ],
    variants: [{ sku: "SHIRT", taxCategoryCode: "standard", weight: 300 }],
  })
  h.conn
    .prepare(
      `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority, includes_tax, created_at, updated_at)
       VALUES ('pl_1', 'Base', 1, 'USD', 'base', 0, 1, ?, ?)`,
    )
    .run(NOW, NOW)
  h.conn
    .prepare(
      `INSERT INTO prices (price_list_id, variant_id, min_qty, amount, currency, created_at, updated_at)
       VALUES (1, 1, 1, 1999, 'USD', ?, ?)`,
    )
    .run(NOW, NOW)
  let version = 0
  const set = async (options: ReturnType<typeof option>[], createMissing = true) => {
    const result = await setProductOptions(h.ctx, { publicId, version, options, createMissing })
    version = result.version
    return result
  }
  const read = async () => {
    const product = await getProduct(h.ctx, publicId)
    if (!product) throw new Error("no product")
    return product
  }
  const combos = async () =>
    (await read()).variants.map((v) => v.optionValues.map((entry) => entry.value).join("/"))
  return { ...h, publicId, set, read, combos }
}

describe("setProductOptions", () => {
  it("adds options to a product on sale and fills in the variants with the first one's price", async () => {
    const { conn, set, read, combos } = await shirt()
    expect(await set([option("Size", "S", "M"), option("Color", "Red")])).toMatchObject({
      version: 1,
      created: 1,
    })
    expect(await combos()).toEqual(["s/red", "m/red"])
    const product = await read()
    expect(product.variants[1]).toMatchObject({ sku: "SHIRT-M-RED", weight: 300 })
    expect(product.options.map((o) => o.name)).toEqual(["Size", "Color"])
    expect(conn.prepare("SELECT amount FROM prices ORDER BY variant_id").pluck().all()).toEqual([
      1999, 1999,
    ])
    expect(
      conn
        .prepare("SELECT count(*) FROM option_value_translations WHERE lang = 'tr'")
        .pluck()
        .get(),
    ).toBe(3)

    // a new value, a rename and a new order; nothing is created without being asked for
    const renamed = { ...option("Size", "M", "S", "L"), name: "Fit" }
    expect(await set([renamed, option("Color", "Red")], false)).toMatchObject({ created: 0 })
    expect((await read()).options[0]).toMatchObject({
      code: "size",
      name: "Fit",
      values: [{ code: "m" }, { code: "s" }, { code: "l" }],
    })
    expect(await combos()).toEqual(["s/red", "m/red"])
  })

  it("keeps values and options that variants depend on", async () => {
    const { ctx, publicId, set, read, combos } = await shirt()
    await set([option("Size", "S", "M")])
    await expect(set([option("Size", "S")])).rejects.toThrow("variants still use M")
    await expect(set([])).rejects.toThrow("would be the same")
    expect(await combos()).toEqual(["s", "m"])

    const medium = (await read()).variants[1]
    if (!medium) throw new Error("no variant")
    await removeVariant(ctx, {
      publicId: medium.publicId,
      productPublicId: publicId,
      version: medium.version,
    })
    await set([option("Size", "S")], false)
    expect((await read()).options[0]?.values).toHaveLength(1)
    await set([], false)
    expect((await read()).options).toEqual([])
    expect(await combos()).toEqual([""])
  })

  it("refuses a stale version and an oversized grid without writing", async () => {
    const { ctx, publicId, set, combos } = await shirt()
    await set([option("Size", "S")])
    const stale = { publicId, version: 0, options: [option("Size", "S", "M")] }
    await expect(setProductOptions(ctx, stale)).rejects.toMatchObject({ code: "CONFLICT" })
    const many = Array.from({ length: 102 }, (_, i) => `V${i}`)
    await expect(set([option("Size", "S"), option("Color", ...many)])).rejects.toThrow("at once")
    expect(await combos()).toEqual(["s"])
  })
})
