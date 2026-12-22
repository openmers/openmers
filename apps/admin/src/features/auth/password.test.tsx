import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ADMIN_MODE_STORAGE_KEY } from "../../lib/adminMode"
import { ApiFail, me, mockApi, unauthenticated } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe("admin password pages", () => {
  it("links from sign in to the forgot page and confirms without naming the account", async () => {
    const api = mockApi({
      "admin.me": unauthenticated,
      "admin.auth.requestPasswordReset": () => ({ ok: true }),
    })
    const user = userEvent.setup()
    const { router } = renderApp("/login")

    await user.click(await screen.findByRole("link", { name: "Forgot password?" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/forgot-password"))
    await user.type(await screen.findByLabelText("Email"), "ada@example.com")
    await user.click(screen.getByRole("button", { name: "Send reset link" }))

    expect(await screen.findByText(/If an active admin account uses this address/)).toBeVisible()
    expect(api.callsTo("admin.auth.requestPasswordReset")[0]?.input).toEqual({
      email: "ada@example.com",
    })
  })

  it("posts the fragment token with the new password, then goes to sign in", async () => {
    const api = mockApi({
      "admin.me": unauthenticated,
      "admin.auth.resetPassword": () => ({ ok: true }),
    })
    const user = userEvent.setup()
    const { router } = renderApp("/reset-password#token=otk_abc")

    await user.type(await screen.findByLabelText("New password"), "correct-horse")
    await user.click(screen.getByRole("button", { name: "Set password" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/login"))
    expect(api.callsTo("admin.auth.resetPassword")[0]?.input).toEqual({
      token: "otk_abc",
      password: "correct-horse",
    })
  })

  it("explains an invalid or used reset link", async () => {
    mockApi({
      "admin.me": unauthenticated,
      "admin.auth.resetPassword": () => {
        throw new ApiFail("INVALID_INPUT", 400)
      },
    })
    const user = userEvent.setup()
    renderApp("/reset-password#token=otk_used")

    await user.type(await screen.findByLabelText("New password"), "correct-horse")
    await user.click(screen.getByRole("button", { name: "Set password" }))

    expect(await screen.findByText(/invalid, expired or already used/)).toBeInTheDocument()
  })

  it("changes the own password from the user menu and reports a wrong current one", async () => {
    let attempts = 0
    const api = mockApi({
      "admin.me": me([]),
      "admin.auth.changePassword": () => {
        attempts += 1
        if (attempts === 1) throw new ApiFail("INVALID_INPUT", 400)
        return { ok: true }
      },
    })
    localStorage.setItem(ADMIN_MODE_STORAGE_KEY, "agent")
    const user = userEvent.setup()
    renderApp("/")

    await user.click(await screen.findByRole("button", { name: "User menu" }))
    await user.click(await screen.findByRole("menuitem", { name: "Change password" }))
    await user.type(await screen.findByLabelText("Current password"), "wrong-horse")
    await user.type(screen.getByLabelText("New password"), "brand-new-horse")
    await user.click(screen.getByRole("button", { name: "Change password" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("The current password is incorrect.")
    for (const label of ["Current password", "New password"]) {
      expect(screen.getByLabelText(label)).toHaveAttribute("maxLength", "128")
    }

    await user.click(screen.getByRole("button", { name: "Change password" }))
    await waitFor(() => expect(api.callsTo("admin.auth.changePassword")).toHaveLength(2))
    expect(api.callsTo("admin.auth.changePassword")[1]?.input).toEqual({
      currentPassword: "wrong-horse",
      newPassword: "brand-new-horse",
    })
  }, 15_000)

  it("changes the own e-mail from the user menu and says why it was refused", async () => {
    const answers = ["INVALID_INPUT", "CONFLICT"] as const
    let attempts = 0
    const api = mockApi({
      "admin.me": me([]),
      "admin.auth.changeEmail": () => {
        const refused = answers[attempts++]
        if (refused) throw new ApiFail(refused, 400)
        return { ok: true }
      },
    })
    const user = userEvent.setup()
    renderApp("/")

    await user.click(await screen.findByRole("button", { name: "User menu" }))
    await user.click(await screen.findByRole("menuitem", { name: "Change e-mail" }))
    await user.type(await screen.findByLabelText("New e-mail"), "new@example.com")
    await user.type(screen.getByLabelText("Current password"), "correct-horse")
    const submit = screen.getByRole("button", { name: "Change e-mail" })
    await user.click(submit)
    expect(await screen.findByText("The current password is incorrect.")).toBeVisible()
    await user.click(submit)
    expect(await screen.findByText(/Another admin already uses/)).toBeVisible()
    await user.click(submit)
    await waitFor(() => expect(screen.queryByLabelText("New e-mail")).toBeNull())
    expect(api.callsTo("admin.auth.changeEmail")[2]?.input).toEqual({
      currentPassword: "correct-horse",
      email: "new@example.com",
    })
  }, 15_000)
})
