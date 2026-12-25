import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi, unauthenticated } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

describe("two-step sign-in", () => {
  it("asks for the code after the password and then opens the admin", async () => {
    let signedIn = false
    const api = mockApi({
      "admin.me": () => (signedIn ? me([])() : unauthenticated()),
      "admin.auth.login": () => ({ ok: true, twoFactor: true }),
      "admin.auth.twoFactorVerify": (input: unknown) => {
        if ((input as { code: string }).code !== "123456") throw new ApiFail("INVALID_INPUT", 400)
        signedIn = true
        return { ok: true }
      },
    })
    const user = userEvent.setup()
    renderApp("/login")
    await user.type(await screen.findByLabelText("Email"), "ada@example.com")
    await user.type(screen.getByLabelText("Password"), "correct-horse")
    await user.click(screen.getByRole("button", { name: "Sign in" }))

    const code = await screen.findByLabelText("Code")
    await user.type(code, "000000")
    await user.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("The code is wrong")
    await user.clear(code)
    await user.type(code, "123456")
    await user.click(screen.getByLabelText(/Don't ask again/))
    await user.click(screen.getByRole("button", { name: "Continue" }))
    expect(await screen.findByRole("heading", { name: /Welcome, Ada/ })).toBeInTheDocument()
    expect(api.callsTo("admin.auth.twoFactorVerify").at(-1)?.input).toEqual({
      code: "123456",
      trustDevice: true,
    })
  })

  it("sets it up from the user menu: key, recovery codes, then a code", async () => {
    let enabled = false
    mockApi({
      "admin.me": me([]),
      "admin.auth.twoFactorStatus": () => ({ enabled }),
      "admin.auth.twoFactorStart": () => ({
        uri: "otpauth://totp/Openmers:ada@example.com?secret=ABC234&issuer=Openmers",
        recoveryCodes: ["aaaaa-11111"],
      }),
      "admin.auth.twoFactorConfirm": () => {
        enabled = true
        return { ok: true }
      },
    })
    const user = userEvent.setup()
    renderApp("/home")
    await user.click(await screen.findByRole("button", { name: "User menu" }))
    await user.click(await screen.findByRole("menuitem", { name: "Two-step sign-in" }))
    await user.type(await screen.findByLabelText("Current password"), "correct-horse")
    await user.click(screen.getByRole("button", { name: "Set up" }))
    expect(await screen.findByText("ABC234")).toBeInTheDocument()
    expect(screen.getByText("aaaaa-11111")).toBeInTheDocument()
    await user.type(screen.getByLabelText("3. Code shown in the app"), "123456")
    await user.click(screen.getByRole("button", { name: "Turn on" }))
    await waitFor(() => expect(screen.getByRole("button", { name: "Turn off" })).toBeVisible())
  })
})
