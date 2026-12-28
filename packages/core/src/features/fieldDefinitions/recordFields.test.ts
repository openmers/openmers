import { describe, expect, it } from "vitest"
import { prepare } from "../catalog/products/__testing__/facetValuesHarness"
import { getShopPage } from "../catalogIndex"
import { createPage, setPageChannels } from "../pages"
import { createFieldDefinition, getRecordFields, setRecordFields } from "./index"

async function withPage() {
  const h = await prepare()
  const { publicId } = await createPage(h.ctx, {
    status: "published",
    translations: [{ lang: "en", title: "About", slug: "about", bodyMd: "Hi" }],
  })
  await setPageChannels(h.ctx, { publicId, channelIds: ["chn_main"] })
  return { ...h, id: publicId }
}

describe("custom fields of other records", () => {
  it("writes only the given keys and shows public ones on the page", async () => {
    const { ctx, conn, id } = await withPage()
    const define = (name: string, extra = {}) =>
      createFieldDefinition(ctx, { entity: "page", name, type: "text", public: true, ...extra })
    await define("Author", { translated: true })
    await define("Size", { type: "dimension" })
    await define("Memo", { public: false })
    conn.prepare(`UPDATE pages SET custom_fields = '{"erp":{"a":1}}'`).run()

    await setRecordFields(ctx, "page", id, {
      author: { en: "Ada", tr: "Ayşe" },
      size: { value: 2, unit: "m" },
      memo: "later",
    })
    // a replaced value does not keep parts of the old one
    expect(await setRecordFields(ctx, "page", id, { author: { en: "Grace" }, memo: null })).toEqual(
      { author: { en: "Grace" }, size: { value: 2, unit: "m" } },
    )
    expect(
      JSON.parse(conn.prepare("SELECT custom_fields FROM pages").pluck().get() as string),
    ).toEqual({ erp: { a: 1 }, author: { en: "Grace" }, size: { value: 2, unit: "m" } })
    const page = await getShopPage({ ...ctx, now: ctx.now } as never, "about", ctx.now + 1)
    expect(page?.fields).toEqual([
      { key: "author", name: "Author", type: "text", value: "Grace" },
      { key: "size", name: "Size", type: "dimension", value: { value: 2, unit: "m" } },
    ])
  })

  it("refuses an unknown key, a wrong value and a missing record", async () => {
    const { ctx, id } = await withPage()
    await createFieldDefinition(ctx, { entity: "page", name: "Size", type: "integer" })
    await expect(setRecordFields(ctx, "page", id, { nope: 1 })).rejects.toMatchObject({
      code: "FIELD_INVALID",
    })
    await expect(setRecordFields(ctx, "page", id, { size: "big" })).rejects.toMatchObject({
      code: "FIELD_INVALID",
    })
    for (const missing of [
      getRecordFields(ctx.platform.db, "order", "ord_none"),
      setRecordFields(ctx, "page", "pag_none", { size: 1 }),
    ]) {
      await expect(missing).rejects.toMatchObject({ code: "FIELD_NOT_FOUND" })
    }
  })

  it("keeps team records out of the shop and the keys an order uses itself free", async () => {
    const { ctx } = await prepare()
    const field = await createFieldDefinition(ctx, {
      entity: "customer",
      name: "Shoe size",
      type: "integer",
      public: true,
    })
    expect(field.public).toBe(false)
    for (const name of ["Checkout", "Info"]) {
      await expect(
        createFieldDefinition(ctx, { entity: "order", name, type: "text" }),
      ).rejects.toMatchObject({ code: "FIELD_INVALID" })
    }
  })
})
