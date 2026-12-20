import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { loadBlog } from "./blogPage"

const api = vi.hoisted(() => ({
  catalog: { post: vi.fn(), posts: vi.fn(), postTag: vi.fn(), resolveSlug: vi.fn() },
}))
const mocks = vi.hoisted(() => ({ loadBlogComments: vi.fn(), toPost: vi.fn() }))

vi.mock("./blogComments", () => ({ loadBlogComments: mocks.loadBlogComments }))
vi.mock("./presentBlog", () => ({
  toPost: mocks.toPost,
  toPostCard: (item: { slug: string }) => ({ slug: item.slug }),
  toPostTag: (tag: { name: string }) => ({ name: tag.name, hreflang: [] }),
}))

const shop = api as unknown as ShopClient
const info = { defaultLang: "en", langs: ["en", "tr"] }

beforeEach(() => {
  vi.clearAllMocks()
  api.catalog.posts.mockResolvedValue({ items: [{ slug: "a" }], nextCursor: null })
  api.catalog.resolveSlug.mockResolvedValue(null)
  api.catalog.postTag.mockResolvedValue({ name: "News" })
  api.catalog.post.mockResolvedValue({ publicId: "post_1" })
  mocks.loadBlogComments.mockResolvedValue(null)
  mocks.toPost.mockReturnValue({
    title: "Hello",
    seoTitle: null,
    seoDescription: null,
    excerpt: "<p>Short <b>intro</b></p>",
    hreflang: [{ lang: "tr", slug: "merhaba" }],
  })
})

describe("loadBlog index", () => {
  it("lists posts with language alternates and paging paths", async () => {
    api.catalog.posts.mockResolvedValueOnce({ items: [{ slug: "a" }], nextCursor: "c/2" })
    const result = await loadBlog(shop, { lang: "en", section: "blog" }, info, "/blog", "17:3")
    expect(api.catalog.posts).toHaveBeenCalledWith({ cursor: "17:3", limit: 24 })
    expect(result).toMatchObject({
      view: "blog",
      postCards: [{ slug: "a" }],
      canonicalPath: "/blog?page=17%3A3",
      nextPagePath: "/blog?page=c%2F2",
      alternates: [
        { lang: "en", path: "/blog" },
        { lang: "tr", path: "/tr/blog" },
      ],
    })
  })

  it("keeps the bare canonical path without a page and omits the next page", async () => {
    const result = await loadBlog(shop, { lang: "en", section: "blog" }, info, "/blog", undefined)
    expect(result).toMatchObject({ canonicalPath: "/blog", nextPagePath: undefined })
  })

  it("falls back to the first page for a malformed cursor", async () => {
    const result = await loadBlog(shop, { lang: "en", section: "blog" }, info, "/blog", "x:1")
    expect(api.catalog.posts).toHaveBeenCalledWith({ cursor: undefined, limit: 24 })
    expect(result).toMatchObject({ canonicalPath: "/blog" })
  })
})

describe("loadBlog post", () => {
  const parsed = { lang: "en", section: "blog" as const, slug: "hello" }

  it("loads the post, its comments and a text description from the excerpt", async () => {
    const params = new URLSearchParams("comment=pending")
    const result = await loadBlog(shop, parsed, info, "/blog/hello", undefined, params)
    expect(mocks.loadBlogComments).toHaveBeenCalledWith(shop, "post_1", "en", params)
    if (!result || "redirect" in result) throw new Error("expected post")
    expect(result.view).toBe("post")
    expect(result.title).toBe("Hello")
    expect(result.description).toBe("Short intro")
    expect(result.alternates).toEqual([
      { lang: "tr", path: "/tr/blog/merhaba" },
      { lang: "en", path: "/blog/hello" },
    ])
  })

  it("redirects a renamed slug and returns null otherwise", async () => {
    api.catalog.post.mockRejectedValue(new RpcError("NOT_FOUND"))
    api.catalog.resolveSlug.mockResolvedValueOnce({ slug: "hello-new" })
    expect(await loadBlog(shop, parsed, info, "/blog/hello", undefined)).toEqual({
      redirect: "/blog/hello-new",
    })
    expect(api.catalog.resolveSlug).toHaveBeenCalledWith({ slug: "hello", kind: "post" })
    expect(await loadBlog(shop, parsed, info, "/blog/hello", undefined)).toBeNull()
  })

  it("rethrows errors other than NOT_FOUND", async () => {
    api.catalog.post.mockRejectedValueOnce(new RpcError("INTERNAL"))
    await expect(loadBlog(shop, parsed, info, "/blog/hello", undefined)).rejects.toThrow()
  })
})

describe("loadBlog tag", () => {
  const parsed = { lang: "en", section: "blog" as const, tag: "news" }

  it("lists the tag's posts with paging", async () => {
    api.catalog.posts.mockResolvedValueOnce({ items: [], nextCursor: "n" })
    const result = await loadBlog(shop, parsed, info, "/blog/tag/news", "n:4")
    expect(api.catalog.posts).toHaveBeenCalledWith({ tag: "news", cursor: "n:4", limit: 24 })
    expect(result).toMatchObject({
      view: "blogTag",
      tagHeading: "News",
      canonicalPath: "/blog/tag/news?page=n%3A4",
      nextPagePath: "/blog/tag/news?page=n",
      alternates: [{ lang: "en", path: "/blog/tag/news" }],
    })
  })

  it("redirects a renamed tag and returns null when unresolved", async () => {
    api.catalog.postTag.mockRejectedValue(new RpcError("NOT_FOUND"))
    api.catalog.resolveSlug.mockResolvedValueOnce({ slug: "updates" })
    const result = await loadBlog(shop, parsed, info, "/blog/tag/news", undefined)
    expect(result).toEqual({ redirect: expect.stringMatching(/\/blog\/.+\/updates$/) })
    expect(api.catalog.resolveSlug).toHaveBeenCalledWith({ slug: "news", kind: "postTag" })
    api.catalog.resolveSlug.mockRejectedValueOnce(new Error("down"))
    expect(await loadBlog(shop, parsed, info, "/blog/tag/news", undefined)).toBeNull()
  })
})
