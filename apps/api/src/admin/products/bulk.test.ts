import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { HOST, harness, setupAndLogin } from "./__testing__/harness"

describe("admin product bulk endpoints", () => {
  it("create and delete return one result per entry", async () => {
    const h = await harness()
    const products = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin.products
    h.setup()
    const item = (name: string, slug: string, sku: string) => ({
      translations: [{ lang: "en", name, slug }],
      variants: [{ sku, taxCategoryCode: "standard" }],
    })

    const created = await products.createMany.$post({
      json: {
        items: [
          item("One", "one", "B-1"),
          item("Two", "two", "B-2"),
          item("Three", "three", "B-1"),
        ],
      },
    })
    expect(created.status).toBe(200)
    const rows = (await created.json()) as {
      ok: boolean
      index: number
      value?: { publicId: string }
      code?: string
    }[]
    expect(rows.map((row) => [row.index, row.ok, row.code])).toEqual([
      [0, true, undefined],
      [1, true, undefined],
      [2, false, "CONFLICT"],
    ])
    const ids = rows.flatMap((row) => (row.value ? [row.value.publicId] : []))

    const deleted = await products.deleteMany.$post({
      json: { items: ids.map((publicId) => ({ publicId, version: 0 })) },
    })
    expect(deleted.status).toBe(200)
    const results = (await deleted.json()) as {
      index: number
      ok: boolean
      value?: { publicId: string }
    }[]
    expect(results.map((row) => [row.index, row.ok])).toEqual([
      [0, true],
      [1, true],
    ])
    expect((await products.get.$post({ json: { publicId: ids[0] ?? "" } })).status).toBe(404)
  })
})

describe("admin product createMany slug generation", () => {
  it("same-named entries in one call get distinct generated slugs", async () => {
    const h = await harness()
    const products = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin.products
    h.setup()
    const created = await products.createMany.$post({
      json: {
        items: [
          {
            translations: [{ lang: "en", name: "Twin" }],
            variants: [{ sku: "TWIN-A", taxCategoryCode: "standard" }],
          },
          {
            translations: [{ lang: "en", name: "Twin" }],
            variants: [{ sku: "TWIN-B", taxCategoryCode: "standard" }],
          },
        ],
      },
    })
    expect(created.status).toBe(200)
    const rows = (await created.json()) as {
      index: number
      ok: boolean
      value?: { publicId: string }
    }[]
    expect(rows.map((row) => [row.index, row.ok])).toEqual([
      [0, true],
      [1, true],
    ])
    const slugs = await Promise.all(
      rows.map(async (row) => {
        const publicId = row.value?.publicId ?? ""
        const detail = (await (await products.get.$post({ json: { publicId } })).json()) as {
          translations: { slug: string }[]
        }
        return detail.translations[0]?.slug
      }),
    )
    expect(slugs).toEqual(["twin", "twin-2"])
  })
})

describe("admin variant updateMany", () => {
  it("writes the good entries and reports the stale and unknown ones", async () => {
    const h = await harness()
    const products = rpcTestClient(h.app, HOST, await setupAndLogin(h)).admin.products
    h.setup()
    const created = await products.create.$post({
      json: {
        translations: [{ lang: "en", name: "Shirt" }],
        variants: [
          { sku: "S-1", taxCategoryCode: "standard" },
          { sku: "S-2", taxCategoryCode: "standard" },
        ],
      },
    })
    const { publicId } = (await created.json()) as { publicId: string }
    const read = async () =>
      (await (await products.get.$post({ json: { publicId } })).json()) as {
        variants: { publicId: string; version: number; sku: string; weight: number | null }[]
      }
    const [first, second] = (await read()).variants
    const entry = (id: string, version: number) => ({
      publicId: id,
      productPublicId: publicId,
      version,
      patch: { weight: 250 },
    })
    const updated = await products.variants.updateMany.$post({
      json: {
        items: [
          entry(first?.publicId ?? "", first?.version ?? 0),
          entry(second?.publicId ?? "", (second?.version ?? 0) + 5),
          entry("var_missing", 0),
        ],
      },
    })
    expect(updated.status).toBe(200)
    const rows = (await updated.json()) as { index: number; ok: boolean; code?: string }[]
    expect(rows.map((row) => [row.index, row.ok, row.code])).toEqual([
      [0, true, undefined],
      [1, false, "CONFLICT"],
      [2, false, "NOT_FOUND"],
    ])
    const after = await read()
    expect(after.variants.map((v) => [v.sku, v.weight])).toEqual([
      ["S-1", 250],
      ["S-2", null],
    ])
  })
})
