import { describe, expect, it } from "vitest"
import { prepare } from "../features/catalog/products/__testing__/facetValuesHarness"
import { createProduct } from "../features/catalog/products/createProduct"
import { getProduct } from "../features/catalog/products/queries/getProduct"
import { updateProduct } from "../features/catalog/products/updateProduct"
import { createPage } from "../features/pages"
import { runScheduledPublishing } from "./runScheduledPublishing"

const HOUR = 3_600_000

describe("scheduled publishing", () => {
  it("makes a draft active at its time, once, and drops cached pages that became visible", async () => {
    const h = await prepare()
    const { ctx } = h
    const purged: (readonly string[])[] = []
    const p = {
      ...ctx.platform,
      purge: async (tags: readonly string[]) => {
        purged.push(tags)
      },
    }
    const at = ctx.now + HOUR
    const make = (sku: string, publishAt: number | null) =>
      createProduct(ctx, {
        publishAt,
        translations: [{ lang: "en", name: sku }],
        variants: [{ sku, taxCategoryCode: "standard" }],
      })
    const due = await make("DUE", at)
    const plain = await make("PLAIN", null)
    const byHand = await make("HAND", at)
    await updateProduct(ctx, { ...byHand, patch: { status: "active" } })
    expect((await getProduct(ctx, byHand.publicId))?.publishAt).toBeNull()
    await createPage(ctx, {
      status: "published",
      publishedAt: at,
      translations: [{ lang: "en", title: "Launch" }],
    })

    expect(await runScheduledPublishing(p, at - 1, ctx.now)).toBe(0)
    expect(purged).toEqual([])
    expect(await runScheduledPublishing(p, at, at - 1)).toBe(1)
    expect(purged).toEqual([["pages"]])
    expect(await getProduct(ctx, due.publicId)).toMatchObject({
      status: "active",
      publishAt: null,
      version: 1,
    })
    expect((await getProduct(ctx, plain.publicId))?.status).toBe("draft")
    expect(await runScheduledPublishing(p, at + 1, at)).toBe(0)
  })
})
