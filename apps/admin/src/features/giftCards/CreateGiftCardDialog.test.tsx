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

const PERMS = ["customers:read", "customers:write"]

async function openDialog() {
  const api = mockApi({
    "admin.me": me(PERMS),
    "admin.giftCards.list": () => ({ items: [] }),
    "admin.giftCards.create": () => ({
      code: "ABCD-EFGH-IJKL-MNOP",
      giftCard: {
        publicId: "gft_new",
        codeLast4: "MNOP",
        amount: 1250,
        currency: "USD",
        status: "active",
        note: null,
        expiresAt: null,
        redeemedAt: null,
        createdAt: 1_700_000_000_000,
      },
    }),
  })
  renderApp("/gift-cards?embedded=1")
  const user = userEvent.setup()
  await user.click(await screen.findByRole("button", { name: "Create gift card" }))
  const dialog = within(await screen.findByRole("dialog"))
  return { api, user, dialog }
}

describe("CreateGiftCardDialog", () => {
  it("explains why the button is disabled for invalid amount and currency", async () => {
    const { user, dialog } = await openDialog()
    const button = dialog.getByRole("button", { name: "Create gift card" })

    expect(button).toBeDisabled()
    expect(dialog.getByLabelText("Amount")).toHaveAttribute("aria-invalid", "true")
    expect(dialog.getByText("Enter an amount greater than 0.")).toBeInTheDocument()

    const currency = dialog.getByLabelText("Currency")
    await user.clear(currency)
    await user.type(currency, "US")
    expect(currency).toHaveAttribute("aria-invalid", "true")
    expect(dialog.getByText("Use a 3-letter currency code, e.g. USD.")).toBeInTheDocument()
  })

  it("submits a valid gift card and shows the code once", async () => {
    const { api, user, dialog } = await openDialog()

    await user.type(dialog.getByLabelText("Amount"), "12.50")
    await user.click(dialog.getByRole("button", { name: "Create gift card" }))

    await waitFor(() =>
      expect(api.callsTo("admin.giftCards.create")[0]?.input).toEqual({
        amount: 1250,
        currency: "USD",
        expiresAt: null,
      }),
    )
    expect(
      await screen.findByText("This code is shown only once. Copy it now."),
    ).toBeInTheDocument()
    expect(screen.getByLabelText("Gift card code")).toHaveValue("ABCD-EFGH-IJKL-MNOP")
  })
})
