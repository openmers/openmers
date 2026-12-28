import { RpcError } from "@openmers/contract/client"
import { expect, it, vi } from "vitest"
import type { ChannelInfo } from "./api"
import { pageRedirect } from "./pageRedirect"
import { requestAddresses } from "./requestHost"

const calls = vi.hoisted(() => ({ written: {} as Record<string, string> }))
vi.mock("./api", () => ({
  createShopApi: () => ({
    catalog: {
      place: async ({ slug, kind }: { slug: string; kind?: string }) => {
        const known: Record<string, string> = { mug: "product", cup: "product", cups: "collection" }
        const now = slug === "old-mug" ? "mug" : slug
        if (!known[now] || (kind && kind !== known[now])) throw new RpcError("NOT_FOUND")
        return { kind: known[now], slug: now }
      },
      pageRedirect: async ({ path, also }: { path: string; also?: string }) => ({
        to: calls.written[path] ?? (also && calls.written[also]) ?? null,
        status: 301,
      }),
    },
  }),
}))

const go = (
  written: Record<string, string>,
  from: Parameters<typeof pageRedirect>[0] = {
    page: { lang: "tr", section: "products", slug: "mug" },
  },
  short = true,
) => {
  calls.written = written
  const addresses = { short, clashes: {} }
  const info = { defaultLang: "tr", langs: ["tr", "en"], addresses } as unknown as ChannelInfo
  return requestAddresses.run(addresses, () => pageRedirect(from, info)).then((r) => r?.to ?? null)
}

it("sends visitors of a live page where the merchant wrote", async () => {
  expect(await go({})).toBeNull()
  expect(await go({ "/mug": "/cups" })).toBe("/cups")
  // written for the other form of the address
  expect(await go({ "/urunler/mug": "/cups" })).toBe("/cups")
  expect(await go({ "/mug": "/urunler/cup" }, undefined, false)).toBe("/urunler/cup")
  expect(await go({ "/mug": "/sepet" })).toBe("/sepet")
  expect(await go({ "/old-mug": "/cups" }, { path: "/old-mug" })).toBe("/cups")
})

it("goes to the end in one step", async () => {
  expect(await go({ "/mug": "/koleksiyonlar/cups" })).toBe("/cups")
  expect(await go({ "/mug": "/cup", "/urunler/cup": "/cups" })).toBe("/cups")
})

it("leaves out what leads back", async () => {
  expect(await go({ "/mug": "/urunler/mug" })).toBeNull()
  expect(await go({ "/mug": "/old-mug" })).toBeNull()
  expect(await go({ "/mug": "/cup", "/urunler/cup": "/old-mug" })).toBeNull()
})
