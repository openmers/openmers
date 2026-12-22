import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  type AccountOrderDocumentContext,
  handleAccountOrderDocument,
} from "./accountOrdersDocument"
import { ORDER_DOCUMENT_HEADERS } from "./accountOrdersView"
import type { ShopVisitor } from "./api"

const api = vi.hoisted(() => ({ orders: { document: vi.fn() } }))
const created = vi.hoisted(() => ({ lang: "", cookies: [] as string[] }))

vi.mock("./api", () => ({
  createShopApi: (lang: string, visitor: ShopVisitor) => {
    created.lang = lang
    visitor.responseCookies = created.cookies
    return api
  },
  getChannelInfo: async () => ({
    code: "main",
    type: "b2c",
    defaultLang: "en",
    langs: ["en", "tr"],
  }),
}))

function context(lang?: string, query = ""): AccountOrderDocumentContext {
  return {
    request: { method: "GET", headers: new Headers() },
    url: new URL(`https://shop.test/account/orders/ord_1/document${query}`),
    params: { lang, id: "ord_1" },
    response: { status: 200, headers: new Headers() },
  }
}

beforeEach(() => {
  api.orders.document.mockReset()
  api.orders.document.mockResolvedValue({ html: "<p>Order</p>" })
  created.lang = ""
  created.cookies = []
})

describe("handleAccountOrderDocument", () => {
  it("answers an unknown language with 404", async () => {
    const response = await handleAccountOrderDocument(context("zz"))
    expect(response.status).toBe(404)
    expect(api.orders.document).not.toHaveBeenCalled()
  })

  it("redirects the default language prefix with 301 and keeps the query", async () => {
    const response = await handleAccountOrderDocument(context("en", "?print=1"))
    expect(response.status).toBe(301)
    expect(response.headers.get("location")).toBe("/account/orders/ord_1/document?print=1")
    expect(api.orders.document).not.toHaveBeenCalled()
  })

  it("serves the HTML with the document headers", async () => {
    const Astro = context("tr")
    const response = await handleAccountOrderDocument(Astro)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe("<p>Order</p>")
    for (const [name, value] of Object.entries(ORDER_DOCUMENT_HEADERS)) {
      expect(response.headers.get(name)).toBe(value)
    }
    expect(created.lang).toBe("tr")
    expect(api.orders.document).toHaveBeenCalledWith({ id: "ord_1" })
    expect(Astro.response.headers.get("cache-control")).toBe("no-store")
  })

  it("redirects an unauthenticated visitor to sign-in with the API cookies", async () => {
    created.cookies = ["sid=; Max-Age=0"]
    api.orders.document.mockRejectedValueOnce(new RpcError("UNAUTHENTICATED"))
    const response = await handleAccountOrderDocument(context("tr"))
    expect(response.status).toBe(302)
    expect(response.headers.get("location")).toMatch(
      /^\/tr\/account\/sign-in\?next=%2Ftr%2Faccount%2Forders%2Ford_1/,
    )
    expect(response.headers.get("set-cookie")).toBe("sid=; Max-Age=0")
  })

  it("answers a foreign or unknown order with 404", async () => {
    api.orders.document.mockRejectedValueOnce(new RpcError("NOT_FOUND"))
    const response = await handleAccountOrderDocument(context())
    expect(response.status).toBe(404)
    expect(response.headers.get("cache-control")).toBe("no-store")
  })

  it("rethrows unknown errors", async () => {
    const boom = new Error("boom")
    api.orders.document.mockRejectedValueOnce(boom)
    await expect(handleAccountOrderDocument(context())).rejects.toBe(boom)
    api.orders.document.mockRejectedValueOnce(new RpcError("INTERNAL"))
    await expect(handleAccountOrderDocument(context())).rejects.toBeInstanceOf(RpcError)
  })
})
