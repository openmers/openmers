import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  type AccountOrdersContext,
  handleAccountOrder,
  handleAccountOrders,
} from "./accountOrdersPage"

const api = vi.hoisted(() => ({
  orders: { list: vi.fn(), get: vi.fn() },
}))

vi.mock("./api", () => ({
  createShopApi: () => api,
  getChannelInfo: async () => ({
    code: "main",
    type: "b2c",
    defaultLang: "en",
    langs: ["en", "tr"],
  }),
}))

function context(
  options: { lang?: string; method?: string; path?: string; id?: string } = {},
): AccountOrdersContext {
  return {
    request: {
      method: options.method ?? "GET",
      headers: new Headers({ cookie: "sid=1" }),
      formData: async () => new FormData(),
    },
    url: new URL(`https://shop.test${options.path ?? "/account/orders"}`),
    params: { lang: options.lang, id: options.id },
    response: { status: 200, headers: new Headers() },
  }
}

beforeEach(() => {
  api.orders.list.mockReset()
  api.orders.get.mockReset()
  api.orders.list.mockResolvedValue({ items: [], nextCursor: null })
})

describe("handleAccountOrders", () => {
  it("answers an unknown language with 404 and never calls the API", async () => {
    const Astro = context({ lang: "zz" })
    const result = await handleAccountOrders(Astro)
    expect(Astro.response.status).toBe(404)
    expect("view" in result && result.view).toBe("missing")
    expect(Astro.response.headers.get("x-robots-tag")).toBe("noindex")
    expect(api.orders.list).not.toHaveBeenCalled()
  })

  it("redirects the default-language prefix with 301 on GET and 308 otherwise, keeping the query", async () => {
    for (const [method, status] of [
      ["GET", 301],
      ["POST", 308],
    ] as const) {
      const result = await handleAccountOrders(
        context({ lang: "en", method, path: "/en/account/orders?cursor=x" }),
      )
      if (!("response" in result)) throw new Error("expected redirect")
      expect(result.response.status).toBe(status)
      expect(result.response.headers.get("location")).toBe("/account/orders?cursor=x")
    }
  })

  it("drops an invalid cursor and renders the list with prefixed paths", async () => {
    const result = await handleAccountOrders(
      context({ lang: "tr", path: "/tr/account/orders?cursor=not-a-cursor" }),
    )
    expect(api.orders.list).toHaveBeenCalledWith({})
    if (!("view" in result) || result.view !== "orders") throw new Error("expected orders view")
    expect(result.props.ordersPath).toBe("/tr/account/orders")
    expect(result.props.orders).toEqual({ rows: [], nextPath: null })
  })

  it("sends an unauthenticated visitor to sign-in and rethrows other errors", async () => {
    api.orders.list.mockRejectedValueOnce(new RpcError("UNAUTHENTICATED"))
    const result = await handleAccountOrders(context({ lang: "tr" }))
    if (!("response" in result)) throw new Error("expected redirect")
    expect(result.response.status).toBe(302)
    expect(result.response.headers.get("location")).toBe(
      "/tr/account/sign-in?next=%2Faccount%2Forders",
    )
    expect(result.response.headers.get("cache-control")).toBe("no-store")

    api.orders.list.mockRejectedValueOnce(new RpcError("INTERNAL"))
    await expect(handleAccountOrders(context())).rejects.toBeInstanceOf(RpcError)
  })
})

describe("handleAccountOrder", () => {
  it("renders the missing view with 404 when the order is not the visitor's", async () => {
    api.orders.get.mockRejectedValueOnce(new RpcError("NOT_FOUND"))
    const Astro = context({ id: "ord_1", path: "/account/orders/ord_1" })
    const result = await handleAccountOrder(Astro)
    expect(Astro.response.status).toBe(404)
    expect(result).toEqual({ view: "missing", lang: "en", defaultLang: "en" })
  })

  it("redirects the default-language detail URL to the prefix-less one with the encoded id", async () => {
    const result = await handleAccountOrder(context({ lang: "en", id: "a/b" }))
    if (!("response" in result)) throw new Error("expected redirect")
    expect(result.response.headers.get("location")).toBe("/account/orders/a%2Fb")
    expect(api.orders.get).not.toHaveBeenCalled()
  })

  it("sends an unauthenticated visitor to sign-in", async () => {
    api.orders.get.mockRejectedValueOnce(new RpcError("UNAUTHENTICATED"))
    const result = await handleAccountOrder(context({ id: "ord_1", path: "/account/orders/ord_1" }))
    if (!("response" in result)) throw new Error("expected redirect")
    expect(result.response.headers.get("location")).toBe(
      "/account/sign-in?next=%2Faccount%2Forders%2Ford_1",
    )
  })
})
