import { toast } from "@openmers/ui"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

const PERMS = ["customers:read", "customers:write", "channels:read"]

async function openDialog(create?: () => unknown) {
  const api = mockApi({
    "admin.me": me(PERMS),
    "admin.giftCards.list": () => ({ items: [] }),
    "admin.channels.list": () => [
      { code: "main", isDefault: true, defaultCurrency: "USD", currencies: ["USD"] },
    ],
    "admin.giftCards.create":
      create ??
      (() => ({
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
      })),
  })
  renderApp("/gift-cards?embedded=1")
  const user = userEvent.setup()
  await user.click(await screen.findByRole("button", { name: "Create gift card" }))
  const dialog = within(await screen.findByRole("dialog"))
  await waitFor(() =>
    expect(dialog.getByLabelText("Currency")).toHaveTextContent("US Dollar (USD)"),
  )
  return { api, user, dialog }
}

describe("CreateGiftCardDialog", () => {
  it("explains why the button is disabled for an invalid amount", async () => {
    const { user, dialog } = await openDialog()
    const button = dialog.getByRole("button", { name: "Create gift card" })

    expect(button).toBeDisabled()
    expect(dialog.getByLabelText("Amount")).not.toHaveAttribute("aria-invalid")
    await user.type(dialog.getByLabelText("Amount"), "1.005")
    expect(dialog.getByLabelText("Amount")).toHaveAttribute("aria-invalid", "true")
    expect(
      dialog.getByText("Enter an amount greater than 0 with at most 2 decimals."),
    ).toBeInTheDocument()
    expect(button).toBeDisabled()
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

  it("mails the code with a message", async () => {
    const { api, user, dialog } = await openDialog()
    await user.type(dialog.getByLabelText("Amount"), "5")
    expect(dialog.queryByLabelText("Message in the mail (optional)")).not.toBeInTheDocument()
    await user.type(dialog.getByLabelText("E-mail it to (optional)"), "ada@example.com")
    await user.type(dialog.getByLabelText("Message in the mail (optional)"), "Enjoy")
    await user.click(dialog.getByRole("button", { name: "Create gift card" }))
    expect(await screen.findByText(/on its way to ada@example.com/)).toBeInTheDocument()
    expect(api.callsTo("admin.giftCards.create")[0]?.input).toMatchObject({
      sendTo: { email: "ada@example.com", message: "Enjoy" },
    })
  })

  it("limits the expiry to today or later and blocks a past date", async () => {
    const { user, dialog } = await openDialog()
    await user.type(dialog.getByLabelText("Amount"), "5")
    const expires = within(dialog.getByLabelText("Expires (optional)"))
    await user.click(expires.getAllByRole("spinbutton")[0] as HTMLElement)
    await user.keyboard("01012000")
    expect(dialog.getByText("Pick today or a later date.")).toBeInTheDocument()
    expect(dialog.getByRole("button", { name: "Create gift card" })).toBeDisabled()
  })

  it("shows the server's refusal", async () => {
    const { user, dialog } = await openDialog(() => {
      throw new ApiFail("INVALID_INPUT", 400)
    })
    await user.type(dialog.getByLabelText("Amount"), "5")
    await user.click(dialog.getByRole("button", { name: "Create gift card" }))
    expect(await dialog.findByText("Some fields are invalid.")).toBeInTheDocument()
  })
})
