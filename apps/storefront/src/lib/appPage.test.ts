import { afterEach, expect, it, vi } from "vitest"
import { loadAppPage } from "./appPage"

const info = {
  defaultLang: "tr",
  langs: ["tr", "en"],
  apps: [
    {
      key: "licences",
      pages: [{ path: "help", title: { tr: "Yardım", en: "Help" } }],
      product: false,
    },
  ],
}
vi.mock("./api", () => ({ getChannelInfo: async () => info }))
afterEach(() => vi.clearAllMocks())

const open = (path: string, params: Record<string, string>) => {
  const url = new URL(path, "https://shop.test")
  return loadAppPage({ url, params, request: new Request(url) } as never)
}

it("finds a page in the language of its address", async () => {
  const page = await open("/en/apps/licences/help?code=1", { lang: "en", slug: "licences/help" })
  expect(page).toMatchObject({
    title: "Help",
    view: "page:help",
    canonicalPath: "/en/apps/licences/help",
    query: { code: "1" },
  })
  expect(await open("/tr/apps/licences/help", { lang: "tr", slug: "licences/help" })).toEqual({
    redirect: "/apps/licences/help",
  })
})

it("knows no other page", async () => {
  expect(await open("/apps/licences", { slug: "licences" })).toBeNull()
  expect(await open("/apps/licences/help/x", { slug: "licences/help/x" })).toBeNull()
  expect(await open("/de/apps/licences/help", { lang: "de", slug: "licences/help" })).toBeNull()
})
