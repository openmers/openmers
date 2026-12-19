import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const list = () => ({ items: [], nextCursor: null })
const tags = () => ({ items: [] })

describe("New customer", () => {
  it("creates a customer and shows a duplicate e-mail as a readable error", async () => {
    let taken = true
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.list": list,
      "admin.customers.tags.list": tags,
      "admin.customers.create": () => {
        if (taken) throw new ApiFail("CONFLICT", 409)
        return { ok: true, id: "cus_new" }
      },
    })
    const user = userEvent.setup()
    renderApp("/customers?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New customer" }))
    await user.type(screen.getByLabelText("Email"), "ada@example.com")
    await user.type(screen.getByLabelText("First name"), "Ada")
    await user.click(screen.getByRole("button", { name: "Create customer" }))
    expect(
      await screen.findByText("A customer with this email already exists."),
    ).toBeInTheDocument()

    taken = false
    await user.click(screen.getByRole("button", { name: "Create customer" }))
    await waitFor(() =>
      expect(api.callsTo("admin.customers.create").at(-1)?.input).toEqual({
        email: "ada@example.com",
        firstName: "Ada",
        lastName: "",
        phone: "",
      }),
    )
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Create customer" })).not.toBeInTheDocument(),
    )
  })

  it("is hidden without customers:write", async () => {
    mockApi({
      "admin.me": me(["customers:read"]),
      "admin.customers.list": list,
      "admin.customers.tags.list": tags,
    })
    renderApp("/customers?embedded=1")
    expect(await screen.findByText("No customers")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "New customer" })).not.toBeInTheDocument()
  })

  it("links server field issues to their inputs", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.list": list,
      "admin.customers.tags.list": tags,
      "admin.customers.create": () => {
        throw new ApiFail("INVALID_INPUT", 400, "Invalid input", {
          issues: [{ path: ["email"], message: "Enter a valid email." }],
        })
      },
    })
    const user = userEvent.setup()
    renderApp("/customers?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New customer" }))
    await user.type(screen.getByLabelText("Email"), "ada@example.com")
    await user.click(screen.getByRole("button", { name: "Create customer" }))

    const email = screen.getByLabelText("Email")
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid email.")
    expect(email).toHaveAttribute("aria-invalid", "true")
    expect(email).toHaveAttribute("aria-describedby", "new-customer-email-error")
    expect(screen.getByLabelText("First name")).not.toHaveAttribute("aria-invalid")
    expect(screen.getByLabelText("First name")).not.toHaveAttribute("aria-describedby")
  })
})
