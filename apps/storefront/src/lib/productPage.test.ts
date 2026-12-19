import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { handleProductPost, loadProductPage, type ProductPageContext } from "./productPage"
import type { ProductPostContext } from "./reviews"

const api = vi.hoisted(() => ({
  catalog: { product: vi.fn(), resolveSlug: vi.fn() },
}))
const handlers = vi.hoisted(() => ({
  review: vi.fn(),
  backInStock: vi.fn(),
  wishlist: vi.fn(),
  loadBackInStock: vi.fn(),
  toProduct: vi.fn(),
}))

vi.mock("./api", () => ({ createShopApi: () => api }))
vi.mock("./reviews", () => ({
  handleReviewPost: handlers.review,
  loadProductReviews: async () => ({ items: [] }),
  parseReviewCursor: () => undefined,
  reviewNotice: () => "notice",
  reviewNoticeIsError: () => false,
}))
vi.mock("./backInStock", () => ({
  handleBackInStockPost: handlers.backInStock,
  loadBackInStock: handlers.loadBackInStock,
}))
vi.mock("./wishlist", () => ({
  handleWishlistPost: handlers.wishlist,
  loadWishlistToggle: async () => null,
}))
vi.mock("./relatedProducts", () => ({ loadRelatedProducts: async () => [] }))
vi.mock("./present", () => ({ toProduct: handlers.toProduct }))

function postContext(method = "POST", form: () => Promise<FormData> = async () => new FormData()) {
  return {
    request: {
      method,
      headers: new Headers(),
      formData: form,
      clone: () => ({ formData: form }),
    },
    url: new URL("https://shop.test/products/shirt"),
  } as ProductPostContext
}

function pageContext(query = ""): ProductPageContext {
  return {
    request: { headers: new Headers() },
    response: { headers: new Headers() },
    url: new URL(`https://shop.test/tr/products/shirt${query}`),
  }
}

const input = { lang: "tr", defaultLang: "en", slug: "shirt" }

beforeEach(() => {
  vi.clearAllMocks()
  handlers.review.mockResolvedValue(null)
  handlers.backInStock.mockResolvedValue(null)
  handlers.wishlist.mockResolvedValue(null)
  handlers.loadBackInStock.mockResolvedValue({ email: "", notice: null })
  api.catalog.product.mockResolvedValue({ product: { id: "raw" } })
  api.catalog.resolveSlug.mockResolvedValue(null)
  handlers.toProduct.mockReturnValue({
    id: "prd_1",
    title: "Shirt",
    seo: { title: "  ", description: null },
    hreflang: [{ lang: "en", slug: "shirt-en" }],
    variants: [{ inStock: true }],
  })
})

describe("handleProductPost", () => {
  it("ignores non-POST requests and unreadable bodies", async () => {
    expect(await handleProductPost(postContext("GET"))).toBeNull()
    const broken = postContext("POST", () => Promise.reject(new Error("bad body")))
    expect(await handleProductPost(broken)).toBeNull()
    expect(handlers.review).not.toHaveBeenCalled()
  })

  it("stops at the first handler that answers", async () => {
    const answer = new Response(null, { status: 303 })
    handlers.review.mockResolvedValueOnce(answer)
    expect(await handleProductPost(postContext())).toBe(answer)
    expect(handlers.backInStock).not.toHaveBeenCalled()
    expect(handlers.wishlist).not.toHaveBeenCalled()
  })

  it("falls through review, back-in-stock, then favourites with the same form", async () => {
    const answer = new Response(null, { status: 303 })
    handlers.wishlist.mockResolvedValueOnce(answer)
    expect(await handleProductPost(postContext())).toBe(answer)
    const form = handlers.review.mock.calls[0]?.[1]
    expect(handlers.backInStock.mock.calls[0]?.[1]).toBe(form)
    expect(handlers.wishlist.mock.calls[0]?.[1]).toBe(form)
    const order = [handlers.review, handlers.backInStock, handlers.wishlist].map(
      (fn) => fn.mock.invocationCallOrder[0],
    )
    expect(order).toEqual([...order].sort((a, b) => (a ?? 0) - (b ?? 0)))
  })
})

describe("loadProductPage", () => {
  it("returns the model, adds the current language alternate and skips back-in-stock", async () => {
    const result = await loadProductPage(pageContext(), input)
    if (!result || "redirect" in result) throw new Error("expected model")
    expect(result.title).toBe("Shirt")
    expect(result.description).toBe("Shirt")
    expect(result.alternates).toEqual([
      { lang: "en", path: "/products/shirt-en" },
      { lang: "tr", path: "/tr/urunler/shirt" },
    ])
    expect(result.reviews).toMatchObject({ notice: "notice", noticeIsError: false })
    expect(result.backInStock).toBeNull()
    expect(handlers.loadBackInStock).not.toHaveBeenCalled()
  })

  it("loads back-in-stock when a variant is out of stock", async () => {
    handlers.toProduct.mockReturnValueOnce({
      id: "prd_1",
      title: "Shirt",
      seo: { title: "SEO", description: "Desc" },
      hreflang: [],
      variants: [{ inStock: false }],
    })
    const result = await loadProductPage(pageContext(), input)
    if (!result || "redirect" in result) throw new Error("expected model")
    expect(result.title).toBe("SEO")
    expect(result.description).toBe("Desc")
    expect(result.backInStock).toEqual({ email: "", notice: null })
  })

  it("redirects a renamed slug and returns null when nothing resolves", async () => {
    api.catalog.product.mockRejectedValue(new RpcError("NOT_FOUND"))
    api.catalog.resolveSlug.mockResolvedValueOnce({ slug: "shirt-new" })
    expect(await loadProductPage(pageContext(), input)).toEqual({
      redirect: "/tr/urunler/shirt-new",
    })
    api.catalog.resolveSlug.mockResolvedValueOnce({ slug: "shirt" })
    expect(await loadProductPage(pageContext(), input)).toBeNull()
    api.catalog.resolveSlug.mockRejectedValueOnce(new Error("down"))
    expect(await loadProductPage(pageContext(), input)).toBeNull()
  })

  it("rethrows errors other than NOT_FOUND", async () => {
    api.catalog.product.mockRejectedValueOnce(new RpcError("INTERNAL"))
    await expect(loadProductPage(pageContext(), input)).rejects.toThrow()
  })
})
