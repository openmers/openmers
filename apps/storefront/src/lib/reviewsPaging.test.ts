import { describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { loadProductReviews } from "./reviews"

const SUMMARY = { count: 60, average: 4, histogram: [0, 0, 0, 30, 30] as const }

function review(id: string) {
  return {
    id,
    rating: 5,
    title: null,
    body: "Great",
    displayName: "Ada",
    verifiedPurchase: false,
    locale: "en",
    createdAt: Date.UTC(2026, 0, 2),
  }
}

describe("loadProductReviews paging", () => {
  it("moves past the page bound instead of linking back to the same cursor", async () => {
    // page n sits behind cursor c(n-1) and points at c(n)
    const list = vi.fn(async ({ cursor }: { cursor?: string }) => {
      const n = cursor ? Number(cursor.slice(1)) + 1 : 1
      return { items: [review(`rev_${n}`)], nextCursor: `c${n}`, summary: SUMMARY }
    })
    const client = { reviews: { list }, account: { me: vi.fn() } } as unknown as ShopClient

    const model = await loadProductReviews(client, "prd_1", "c5", "en")
    expect(model?.items.map((item) => item.id)).toEqual(["rev_6"])
    expect(model?.nextCursor).toBe("c6")
    expect(model?.count).toBe(60)
    expect(list.mock.calls.length).toBeLessThanOrEqual(6)

    // within the bound the pages still append
    const within = await loadProductReviews(client, "prd_1", "c4", "en")
    expect(within?.items.map((item) => item.id)).toEqual([
      "rev_1",
      "rev_2",
      "rev_3",
      "rev_4",
      "rev_5",
    ])
    expect(within?.nextCursor).toBe("c5")
  })
})
