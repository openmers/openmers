import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { handlePagePost } from "./pagePost"

const api = vi.hoisted(() => ({
  blogComments: { create: vi.fn() },
}))

vi.mock("./api", () => ({
  createShopApi: () => api,
  getChannelInfo: async () => ({ code: "main", type: "b2c", defaultLang: "en", langs: ["en"] }),
}))

function post(path: string, entries: Record<string, string>): Request {
  const body = new FormData()
  for (const [key, value] of Object.entries(entries)) body.set(key, value)
  return new Request(`https://shop.test${path}`, { method: "POST", body })
}

const context = (request: Request) => ({
  request,
  url: new URL(request.url),
})

beforeEach(() => {
  api.blogComments.create.mockReset()
  api.blogComments.create.mockResolvedValue({ id: "cmt_1" })
})

describe("handlePagePost", () => {
  it("handles a blog comment POST after cart and product handlers decline", async () => {
    const response = await handlePagePost(
      context(
        post("/blog/hello", {
          action: "blogComment",
          postId: "pst_1",
          authorName: "Ada",
          body: "Nice post",
        }),
      ),
    )
    expect(response?.status).toBe(303)
    expect(response?.headers.get("location")).toBe("/blog/hello?comment=pending")
    expect(api.blogComments.create).toHaveBeenCalledWith({
      postId: "pst_1",
      authorName: "Ada",
      authorEmail: null,
      body: "Nice post",
      website: undefined,
    })
  })

  it("sends a rate-limited comment back with the rate notice", async () => {
    api.blogComments.create.mockRejectedValueOnce(new RpcError("RATE_LIMITED"))
    const response = await handlePagePost(
      context(
        post("/blog/hello", {
          action: "blogComment",
          postId: "pst_1",
          authorName: "Ada",
          body: "Nice post",
        }),
      ),
    )
    expect(response?.headers.get("location")).toBe("/blog/hello?comment=rate")
  })
})
