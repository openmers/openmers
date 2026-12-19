import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import {
  type BlogCommentPostContext,
  handleBlogCommentPost,
  loadBlogComments,
} from "./blogComments"

const api = vi.hoisted(() => ({
  blogComments: { list: vi.fn(), create: vi.fn() },
}))

vi.mock("./api", () => ({
  createShopApi: () => api,
  getChannelInfo: async () => ({ code: "main", defaultLang: "en", langs: ["en", "tr"] }),
}))

const shop = api as unknown as ShopClient

function commentForm(overrides: Record<string, string> = {}): FormData {
  const data = new FormData()
  const fields = {
    action: "blogComment",
    postId: "post_1",
    authorName: "Ada",
    body: "Nice post",
    ...overrides,
  }
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

function context(
  options: { method?: string; path?: string; formData?: FormData } = {},
): BlogCommentPostContext {
  return {
    request: {
      method: options.method ?? "POST",
      headers: new Headers(),
      formData: async () => options.formData ?? commentForm(),
    },
    url: new URL(`https://shop.test${options.path ?? "/blog/hello"}`),
  }
}

beforeEach(() => {
  api.blogComments.list.mockReset()
  api.blogComments.create.mockReset()
  api.blogComments.list.mockResolvedValue({ items: [] })
  api.blogComments.create.mockResolvedValue({ ok: true })
})

describe("loadBlogComments", () => {
  it("returns null when comments are disabled", async () => {
    api.blogComments.list.mockRejectedValueOnce(new RpcError("APP_DISABLED"))
    expect(await loadBlogComments(shop, "post_1", "en", new URLSearchParams())).toBeNull()
  })

  it("rethrows other errors", async () => {
    api.blogComments.list.mockRejectedValueOnce(new RpcError("INTERNAL"))
    await expect(loadBlogComments(shop, "post_1", "en", new URLSearchParams())).rejects.toThrow()
  })

  it("maps items and marks pending as a non-error notice", async () => {
    api.blogComments.list.mockResolvedValueOnce({
      items: [{ id: "c1", authorName: "Ada", body: "Hi", createdAt: Date.UTC(2026, 0, 2) }],
    })
    const model = await loadBlogComments(
      shop,
      "post_1",
      "en",
      new URLSearchParams("comment=pending"),
    )
    expect(model?.items[0]).toMatchObject({ id: "c1", authorName: "Ada", body: "Hi" })
    expect(model?.items[0]?.dateText).toContain("2026")
    expect(model?.notice).toContain("pending")
    expect(model?.noticeIsError).toBe(false)
  })

  it("flags the rate notice as an error", async () => {
    const model = await loadBlogComments(shop, "p", "en", new URLSearchParams("comment=rate"))
    expect(model?.notice).toBe("Too many comments, try again later.")
    expect(model?.noticeIsError).toBe(true)
  })

  it("ignores prototype keys in the comment query", async () => {
    for (const code of ["__proto__", "constructor", "toString"]) {
      const model = await loadBlogComments(shop, "p", "en", new URLSearchParams({ comment: code }))
      expect(model?.notice).toBeNull()
      expect(model?.noticeIsError).toBe(false)
    }
  })
})

async function location(ctx: BlogCommentPostContext): Promise<string | null> {
  const response = await handleBlogCommentPost(ctx)
  if (!response) throw new Error("expected response")
  expect(response.status).toBe(303)
  return response.headers.get("location")
}

describe("handleBlogCommentPost", () => {
  it("ignores non-POST requests, non-blog paths and other actions", async () => {
    expect(await handleBlogCommentPost(context({ method: "GET" }))).toBeNull()
    expect(await handleBlogCommentPost(context({ path: "/blog" }))).toBeNull()
    expect(await handleBlogCommentPost(context({ path: "/en/blog/hello" }))).toBeNull()
    expect(
      await handleBlogCommentPost(context({ formData: commentForm({ action: "other" }) })),
    ).toBeNull()
    expect(api.blogComments.create).not.toHaveBeenCalled()
  })

  it("redirects to pending after a successful create", async () => {
    expect(await location(context({ path: "/tr/blog/hello" }))).toBe(
      "/tr/blog/hello?comment=pending",
    )
    expect(api.blogComments.create).toHaveBeenCalledWith({
      postId: "post_1",
      authorName: "Ada",
      authorEmail: null,
      body: "Nice post",
      website: undefined,
    })
  })

  it("maps API errors onto notice codes", async () => {
    api.blogComments.create.mockRejectedValueOnce(new RpcError("APP_DISABLED"))
    expect(await location(context())).toBe("/blog/hello")
    api.blogComments.create.mockRejectedValueOnce(new RpcError("RATE_LIMITED"))
    expect(await location(context())).toBe("/blog/hello?comment=rate")
    api.blogComments.create.mockRejectedValueOnce(new RpcError("INVALID_INPUT"))
    expect(await location(context())).toBe("/blog/hello?comment=invalid")
    api.blogComments.create.mockRejectedValueOnce(new Error("boom"))
    expect(await location(context())).toBe("/blog/hello?comment=failed")
  })

  it("rejects oversized or empty fields without calling the API", async () => {
    const cases: Record<string, string>[] = [
      { body: "x".repeat(5001) },
      { authorName: "x".repeat(101) },
      { authorName: "   " },
      { postId: "" },
    ]
    for (const overrides of cases) {
      expect(await location(context({ formData: commentForm(overrides) }))).toBe(
        "/blog/hello?comment=invalid",
      )
    }
    expect(api.blogComments.create).not.toHaveBeenCalled()
  })

  it("accepts fields exactly at the limits", async () => {
    const form = commentForm({ body: "x".repeat(5000), authorName: "y".repeat(100) })
    expect(await location(context({ formData: form }))).toBe("/blog/hello?comment=pending")
  })
})
