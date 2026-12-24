import { describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { loadRelatedProducts } from "./relatedProducts"

const item = (id: string, slug = id) => ({
  product: id,
  slug,
  name: `Product ${id}`,
  sku: id.toUpperCase(),
  thumb: null,
  priceMin: 1000,
  priceMax: 1000,
  priceWas: null,
  currency: "USD",
  stockBucket: "in_stock" as const,
  leadTimeDays: null,
})

function fakeClient(items: ReturnType<typeof item>[] = []) {
  const related = vi.fn().mockResolvedValue({ items, nextCursor: null })
  return { client: { catalog: { related } } as unknown as ShopClient, related }
}

describe("loadRelatedProducts", () => {
  it("reads related products for the product and maps cards", async () => {
    const { client, related } = fakeClient([item("p_2", "lamp"), item("p_3", "desk")])
    const cards = await loadRelatedProducts(client, "p_1", "en", "en")
    expect(related).toHaveBeenCalledTimes(1)
    expect(related).toHaveBeenCalledWith({ product: "p_1" })
    expect(cards).toHaveLength(2)
    expect(cards[0]?.href).toBe("/products/lamp")
    expect(cards[0]?.name).toBe("Product p_2")
  })

  it("renders nothing and makes no call without a product id", async () => {
    const { client, related } = fakeClient([item("p_2")])
    expect(await loadRelatedProducts(client, null, "en", "en")).toEqual([])
    expect(related).not.toHaveBeenCalled()
  })

  it("renders nothing when the related read fails", async () => {
    const { client, related } = fakeClient()
    related.mockRejectedValueOnce(new Error("boom"))
    expect(await loadRelatedProducts(client, "p_1", "en", "en")).toEqual([])
  })
})
