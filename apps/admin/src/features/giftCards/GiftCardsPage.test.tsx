import { toast } from "@openmers/ui"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

const item = {
  publicId: "gft_1",
  codeLast4: "1234",
  amount: 2500,
  currency: "USD",
  status: "active",
  note: "Birthday",
  expiresAt: null,
  redeemedAt: null,
  createdAt: 1_700_000_000_000,
}

const PERMS = ["customers:read", "customers:write"]

describe("GiftCardsPage", () => {
  it("renders the empty state when there are no gift cards", async () => {
    mockApi({
      "admin.me": me(PERMS),
      "admin.giftCards.list": () => ({ items: [] }),
    })
    renderApp("/gift-cards?embedded=1")

    expect(await screen.findByText("No gift cards yet.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Create gift card" })).toBeInTheDocument()
  })

  it("lists gift cards with last four digits, amount and status", async () => {
    const api = mockApi({
      "admin.me": me(PERMS),
      "admin.giftCards.list": () => ({ items: [item] }),
    })
    renderApp("/gift-cards?embedded=1")

    expect(await screen.findByText("••••1234")).toBeInTheDocument()
    expect(screen.getByText("$25.00")).toBeInTheDocument()
    expect(screen.getByText("Unused")).toBeInTheDocument()
    expect(screen.getByText("Birthday")).toBeInTheDocument()
    expect(api.callsTo("admin.giftCards.list")[0]?.input).toEqual({})
  })

  it("voids an active gift card after confirming", async () => {
    const api = mockApi({
      "admin.me": me(PERMS),
      "admin.giftCards.list": () => ({ items: [item] }),
      "admin.giftCards.void": () => ({ giftCard: { ...item, status: "void" } }),
    })
    const user = userEvent.setup()
    renderApp("/gift-cards?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Void" }))
    const dialog = within(await screen.findByRole("alertdialog"))
    await user.click(dialog.getByRole("button", { name: "Void" }))

    await waitFor(() =>
      expect(api.callsTo("admin.giftCards.void")[0]?.input).toEqual({ id: "gft_1" }),
    )
    expect(await screen.findByText("Gift card voided")).toBeInTheDocument()
  })
})
