import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { AUDIT_PAGE_SIZE } from "./AuditPage"

afterEach(() => vi.unstubAllGlobals())

const row = (n: number) => ({
  id: `aud_${n}`,
  createdAt: 1_700_000_000_000 + n,
  actor: { type: "admin", id: 1, name: "Ada" },
  action: "settings:write",
  entityType: "settings",
  entityPublicId: null,
  channelId: 1,
})

describe("AuditPage", () => {
  it("renders audit rows and sends the two filters", async () => {
    const api = mockApi({
      "admin.me": me(["audit:read"]),
      "admin.audit.list": () => ({ items: [row(1)], nextCursor: null }),
    })
    const user = userEvent.setup()
    renderApp("/settings/audit?embedded=1")

    expect(await screen.findByRole("cell", { name: "settings:write" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Ada" })).toBeInTheDocument()

    await user.type(screen.getByLabelText("Filter by action"), "orders:write")
    await waitFor(() =>
      expect(
        api.callsTo("admin.audit.list").some((call) => {
          const input = call.input as { action?: string }
          return input.action === "orders:write"
        }),
      ).toBe(true),
    )

    await user.type(screen.getByLabelText("Filter by entity type"), "order")
    await waitFor(() =>
      expect(
        api.callsTo("admin.audit.list").some((call) => {
          const input = call.input as { entityType?: string }
          return input.entityType === "order"
        }),
      ).toBe(true),
    )
    expect(api.callsTo("admin.audit.list")[0]?.input).toEqual({
      cursor: undefined,
      limit: AUDIT_PAGE_SIZE,
      action: undefined,
      entityType: undefined,
    })
  })

  it("links product, order, page and post entities and leaves other types as text", async () => {
    const entities = [
      { id: "aud_1", entityType: "product", entityPublicId: "prod_1", action: "products:write" },
      { id: "aud_2", entityType: "order", entityPublicId: "ord_1", action: "orders:write" },
      { id: "aud_3", entityType: "page", entityPublicId: "page_1", action: "pages:write" },
      { id: "aud_4", entityType: "post", entityPublicId: "post_1", action: "posts:write" },
      { id: "aud_5", entityType: "settings", entityPublicId: "set_1", action: "settings:write" },
    ]
    mockApi({
      "admin.me": me(["audit:read"]),
      "admin.audit.list": () => ({
        items: entities.map((entity, index) => ({
          ...row(index),
          ...entity,
        })),
        nextCursor: null,
      }),
    })
    renderApp("/settings/audit?embedded=1")

    expect(await screen.findByRole("link", { name: "product · prod_1" })).toHaveAttribute(
      "href",
      "/products/prod_1?embedded=1",
    )
    expect(screen.getByRole("link", { name: "order · ord_1" })).toHaveAttribute(
      "href",
      "/orders/ord_1?embedded=1",
    )
    expect(screen.getByRole("link", { name: "page · page_1" })).toHaveAttribute(
      "href",
      "/pages/page_1?embedded=1",
    )
    expect(screen.getByRole("link", { name: "post · post_1" })).toHaveAttribute(
      "href",
      "/blog/post_1?embedded=1",
    )
    expect(screen.getByText("settings · set_1").closest("a")).toBeNull()
  })
})
