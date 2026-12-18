import { screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const draft = (overrides: Record<string, unknown>) => ({
  kind: "product",
  publicId: "prod_1",
  name: "Draft",
  sessionId: "ags_1",
  createdAt: 1_700_000_000_000,
  undoneAt: 1_700_000_100_000,
  ...overrides,
})

describe("RecoverableDraftsTable", () => {
  it("links posts to the blog editor and variants to their product page", async () => {
    mockApi({
      "admin.me": me(["agent:use", "products:write", "pages:write"]),
      "admin.agent.drafts.list": () => ({ items: [] }),
      "admin.agent.drafts.recoverable": () => ({
        items: [
          draft({ kind: "post", publicId: "post_1", name: "Launch post" }),
          draft({
            kind: "variant",
            publicId: "var_1",
            productPublicId: "prod_1",
            name: "Red tee",
          }),
          draft({ kind: "variant", publicId: "var_2", name: "No product" }),
        ],
        skippedKinds: [],
      }),
    })
    renderApp("/agent-drafts?embedded=1")

    const post = await screen.findByRole("link", { name: "Launch post" })
    expect(post).toHaveAttribute("href", "/blog/post_1?embedded=1")

    const variant = await screen.findByRole("link", { name: "Red tee" })
    expect(variant).toHaveAttribute("href", "/products/prod_1?embedded=1")

    expect(screen.getByText("No product").closest("a")).toBeNull()
  })
})
