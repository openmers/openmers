import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

describe("HomeSetup", () => {
  it("opens one step at a time, each with the link to its screen", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.onboarding.checklist": () => ({
        steps: [
          { key: "payment_method", done: false },
          { key: "product", done: true },
          { key: "domain", done: false },
        ],
        pending: ["payment_method", "domain"],
      }),
    })
    renderApp("/home?embedded=1")

    expect(await screen.findByText("Finish setting up your store")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Add a payment method" })).toHaveAttribute(
      "href",
      expect.stringContaining("/settings/payments"),
    )
    expect(screen.getByText("1 of 3 done")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Add a store domain" }))
    expect(screen.getByRole("link", { name: "Add a store domain" })).toHaveAttribute(
      "href",
      expect.stringContaining("/settings/channels"),
    )
    expect(screen.queryByRole("link", { name: "Add a payment method" })).not.toBeInTheDocument()
  })

  it("renders nothing when no step is pending", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.onboarding.checklist": () => ({
        steps: [{ key: "product", done: true }],
        pending: [],
      }),
    })
    renderApp("/home?embedded=1")

    await waitFor(() =>
      expect(screen.queryByText("Finish setting up your store")).not.toBeInTheDocument(),
    )
  })

  it("shows the API message instead of hiding when the checklist request fails", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.onboarding.checklist": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    renderApp("/home?embedded=1")

    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
    expect(screen.queryByText("Finish setting up your store")).not.toBeInTheDocument()
  })
})
