import { screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const icon = { glyph: "message", color: "green" }

it("shows again what was read before the app went live", async () => {
  const { callsTo } = mockApi({
    "admin.me": me(["apps:read", "apps:write"]),
    "admin.storeApps.list": () => ({
      available: true,
      items: [
        {
          key: "cart-share",
          name: "Share cart",
          icon,
          description: "A link of the cart",
          // paused: the frames of a live one need a real browser
          enabled: false,
          currentVersion: 1,
          permissions: ["orders:read"],
          hasPage: true,
          health: { state: "ok", error: null, unused: false },
          source: null,
          liveDraft: "sad_9",
          drafts: [],
        },
      ],
    }),
    "admin.storeApps.drafts.review": () => ({
      id: "sad_9",
      app: { key: "cart-share", name: "Share cart", icon },
      status: "applied",
      revision: 0,
      liveVersion: 1,
      outdated: true,
      source: null,
      problems: [],
      files: [],
      changes: [{ name: "share.js", before: null, after: "a" }],
      permissions: { added: ["orders:read"], removed: [], kept: [] },
      functions: ["share"],
      events: [],
      schedules: [],
      hasPage: true,
      services: [],
      checkout: null,
      storefront: { pages: [], places: ["cart"], product: false, functions: ["share"] },
      buyers: { orderInfo: false, mail: false, credit: null },
    }),
  })
  renderApp("/settings/apps/cart-share?embedded=1")
  expect(await screen.findByText("On the cart page")).toBeInTheDocument()
  expect(callsTo("admin.storeApps.drafts.review")[0]?.input).toEqual({ id: "sad_9" })
  expect(screen.getByText("orders:read")).toBeInTheDocument()
  expect(screen.getByText("share.js")).toBeInTheDocument()
  expect(screen.getByText(/Choose Resume/)).toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Versions" })).toHaveAttribute(
    "href",
    expect.stringContaining("/settings/apps/cart-share/versions"),
  )
  expect(screen.queryByText(/This is a preview/)).toBeNull()
})
