import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

describe("MarketsPage", () => {
  it("shows an empty state instead of a table when there are no markets", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.markets.list": () => [],
    })
    renderApp("/settings/markets?embedded=1")
    expect(await screen.findByText("No markets yet.")).toBeInTheDocument()
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
  })

  it("lists markets when present", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.markets.list": () => [
        {
          id: "mkt_de",
          name: "Germany",
          currency: "EUR",
          lang: "de",
          enabled: true,
          position: 0,
          pricedVariantCount: 3,
        },
        {
          id: "mkt_fr",
          name: "France",
          currency: "EUR",
          lang: "fr",
          enabled: true,
          position: 1,
          pricedVariantCount: 1,
        },
      ],
    })
    renderApp("/settings/markets?embedded=1")
    expect(await screen.findByText("Germany")).toBeInTheDocument()
    expect(screen.getByText(/3 variants priced in EUR/)).toBeInTheDocument()
    expect(screen.getByText(/1 variant priced in EUR/)).toBeInTheDocument()
  })

  it("links market validation errors to their inputs", async () => {
    mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.markets.list": () => [],
    })
    const user = userEvent.setup()
    renderApp("/settings/markets?embedded=1")

    await user.click(await screen.findByRole("link", { name: "New market" }))
    await screen.findByLabelText("Currency")
    await user.type(screen.getByLabelText("Position"), "1")
    await user.click(screen.getByRole("button", { name: "Save" }))

    const labels = { name: "Name", currency: "Currency", lang: "Language" }
    for (const [field, label] of Object.entries(labels)) {
      const input = screen.getByLabelText(label)
      expect(input).toHaveAttribute("aria-invalid", "true")
      expect(input).toHaveAttribute("aria-describedby", `market-${field}-error`)
      const hint = document.getElementById(`market-${field}-error`)
      expect(hint).toHaveAttribute("role", "alert")
    }
  })

  it("shows the error alert when listing fails", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.markets.list": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    renderApp("/settings/markets?embedded=1")
    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
  })
})
