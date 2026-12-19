import { describe, expect, it } from "vitest"
import { getProductView } from "./getProductView"
import { type CatalogIndexCtx, toCard } from "./shared"

const storage = { url: (key: string) => `https://cdn.test/${key}` }

const card = (thumb: unknown) =>
  toCard(storage, { product_public_id: "prd_1", slug: "s", name: "n", sku: "k", thumb })

describe("toCard thumb", () => {
  it("builds the thumb from stored JSON", () => {
    const thumb = JSON.stringify({ key: "a.jpg", width: 10, height: 10, sizes: [] })
    expect(card(thumb).thumb?.url).toBe("https://cdn.test/a.jpg")
  })

  it("skips a corrupt thumb", () => {
    expect(card("{nope").thumb).toBeNull()
  })
})

const ctxWith = (data: unknown) =>
  ({
    platform: { storage, batch: async () => [[{ data }]] },
    channel: { id: 1 },
    lang: "en",
  }) as unknown as CatalogIndexCtx

describe("getProductView", () => {
  it("returns the parsed view", async () => {
    const view = await getProductView(ctxWith(JSON.stringify({ name: "Mug" })), "mug")
    expect(view).toMatchObject({ name: "Mug", images: [], variants: [] })
  })

  it("returns null for a corrupt row", async () => {
    expect(await getProductView(ctxWith("{bad"), "mug")).toBeNull()
  })
})
