import { describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { loadLegalPages } from "./legalPages"

function stubClient(items: { role: string; slug: string }[]) {
  const legalPages = vi.fn().mockResolvedValue({ items })
  return { client: { catalog: { legalPages } } as unknown as ShopClient, legalPages }
}

describe("loadLegalPages", () => {
  it("maps known labels, falls back to the role and localizes the path", async () => {
    const { client, legalPages } = stubClient([
      { role: "terms", slug: "terms" },
      { role: "custom", slug: "custom" },
    ])
    const links = await loadLegalPages(new Request("https://shop.test/"), "tr", "en", client)
    expect(legalPages).toHaveBeenCalled()
    expect(links).toEqual([
      { role: "terms", label: "Terms", href: "/tr/sayfalar/terms" },
      { role: "custom", label: "custom", href: "/tr/sayfalar/custom" },
    ])
  })

  it("returns an empty list on API error", async () => {
    const legalPages = vi.fn().mockRejectedValue(new Error("down"))
    const client = { catalog: { legalPages } } as unknown as ShopClient
    expect(await loadLegalPages(new Request("https://shop.test/"), "en", "en", client)).toEqual([])
  })
})
