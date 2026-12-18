import { screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

describe("BlogCommentsPage", () => {
  it("links each comment's post id to the post page", async () => {
    mockApi({
      "admin.me": me(["pages:read"]),
      "admin.blogComments.list": () => ({
        items: [
          {
            id: "bcm_1",
            postId: "post_1",
            authorName: "Ada",
            authorEmail: "ada@example.com",
            body: "Nice post",
            status: "pending",
            createdAt: 1_700_000_000_000,
          },
        ],
        nextCursor: null,
      }),
    })
    renderApp("/blog/comments")

    const link = await screen.findByRole("link", { name: "post_1" })
    expect(link).toHaveAttribute("href", "/blog/post_1")
  })
})
