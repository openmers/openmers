import { screen } from "@testing-library/react"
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
      ],
    })
    renderApp("/settings/markets?embedded=1")
    expect(await screen.findByText("Germany")).toBeInTheDocument()
    expect(screen.getByText("3 variants priced in EUR")).toBeInTheDocument()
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
