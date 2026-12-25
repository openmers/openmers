import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const figures = {
  visitors: 40,
  cart: 10,
  checkout: 5,
  orders: 2,
  sales: [{ currency: "USD", amount: 5000 }],
}
const campaign = {
  publicId: "mcm_1",
  name: "Spring",
  code: "spring",
  also: [],
  links: [{ code: "abc1234", path: "/products/mug", source: "instagram" }],
  createdAt: 1,
}
const handlers = () => ({
  "admin.me": me(["promotions:read", "promotions:write"]),
  "admin.marketing.report": () => ({
    from: "2026-01-01",
    to: "2026-01-30",
    campaigns: [{ ...campaign, figures, sources: [{ source: "instagram", ...figures }] }],
    unassigned: [{ code: "summer", ...figures }],
    sources: [
      { source: "", ...figures },
      { source: null, ...figures },
    ],
  }),
  "admin.marketing.get": () => campaign,
})

describe("marketing campaigns", () => {
  it("lists what each campaign brought and names nobody tracks", async () => {
    mockApi(handlers())
    renderApp("/marketing?embedded=1")
    const row = (await screen.findByRole("link", { name: "Spring" })).closest("tr")
    if (!row) throw new Error("no row")
    expect(within(row).getByText("5.0%")).toBeInTheDocument()
    expect(within(row).getByText("$50.00")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "summer" })).toHaveAttribute(
      "href",
      expect.stringContaining("code=summer"),
    )
    expect(screen.getByText("Direct")).toBeInTheDocument()
  })

  it("creates a campaign with a link to a page of the shop", async () => {
    const api = mockApi({ ...handlers(), "admin.marketing.create": () => campaign })
    const user = userEvent.setup()
    renderApp("/marketing/new?embedded=1")
    await user.type(await screen.findByLabelText("Name"), "Spring")
    await user.type(screen.getByLabelText("Shared on"), "instagram")
    const page = screen.getByLabelText("Opens this page")
    await user.clear(page)
    await user.click(page)
    await user.paste("http://localhost:4321/products/mug")
    expect(page).toHaveValue("/products/mug")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.marketing.create")[0]?.input).toMatchObject({
        name: "Spring",
        links: [{ path: "/products/mug", source: "instagram" }],
      }),
    )
    expect(await screen.findByText(/\/s\/abc1234$/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Download QR code" })).toBeInTheDocument()
  })
})
