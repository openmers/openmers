import { screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const draft = (overrides: Record<string, unknown> = {}) => ({
  kind: "product",
  publicId: "prod_1",
  name: "Draft product",
  sessionId: "ags_1",
  createdAt: 1_700_000_000_000,
  ...overrides,
})

const baseHandlers = (drafts: () => unknown) => ({
  "admin.me": me(["agent:use", "agent:publish"]),
  "admin.agent.drafts.list": drafts,
  "admin.agent.drafts.recoverable": () => ({ items: [], skippedKinds: [] }),
})

describe("AgentDraftsPage", () => {
  it("shows a loading skeleton while drafts are pending", async () => {
    mockApi(baseHandlers(() => new Promise(() => {})))
    const { container } = renderApp("/agent-drafts?embedded=1")
    await waitFor(() => expect(container.querySelector(".animate-shimmer")).not.toBeNull())
  })

  it("shows the error alert when drafts fail", async () => {
    mockApi(
      baseHandlers(() => {
        throw new ApiFail("INTERNAL", 500)
      }),
    )
    renderApp("/agent-drafts?embedded=1")
    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
  })

  it("shows the empty state when there are no drafts", async () => {
    mockApi(baseHandlers(() => ({ items: [] })))
    renderApp("/agent-drafts?embedded=1")
    expect(await screen.findByText(/No drafts waiting for review/)).toBeInTheDocument()
  })

  it("lists drafts with kind, name and session link", async () => {
    mockApi(
      baseHandlers(() => ({
        items: [draft(), draft({ kind: "promotion", publicId: "promo_1", name: "Spring sale" })],
      })),
    )
    renderApp("/agent-drafts?embedded=1")
    expect(await screen.findByRole("link", { name: "Draft product" })).toHaveAttribute(
      "href",
      expect.stringContaining("/products/prod_1"),
    )
    expect(screen.getByRole("link", { name: "Spring sale" })).toHaveAttribute(
      "href",
      expect.stringContaining("/promotions/promo_1"),
    )
    expect(screen.getByText("Product")).toBeInTheDocument()
    expect(screen.getByText("Promotion")).toBeInTheDocument()
  })
})
