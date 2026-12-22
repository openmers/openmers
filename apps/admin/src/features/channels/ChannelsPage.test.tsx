import { screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const channels = () => [
  {
    id: "chn_main",
    code: "main",
    statementName: "Acme Store",
    defaultCurrency: "USD",
    defaultLang: "en",
    isDefault: true,
  },
  { id: "chn_de", code: "de", defaultCurrency: "EUR", defaultLang: "de", isDefault: false },
]

describe("ChannelsPage", () => {
  it("lists channels with a link and the default badge", async () => {
    mockApi({ "admin.me": me(["channels:read"]), "admin.channels.list": channels })
    renderApp("/settings/channels?embedded=1")

    const link = await screen.findByRole("link", { name: "Acme Store" })
    expect(link).toHaveAttribute("href", expect.stringContaining("/settings/channels/chn_main"))
    expect(screen.getByRole("cell", { name: "main" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "de" })).toBeInTheDocument()
    expect(screen.getByText("Default")).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "EUR" })).toBeInTheDocument()
  })

  it("shows an empty state instead of a table when there are no channels", async () => {
    mockApi({ "admin.me": me(["channels:read"]), "admin.channels.list": () => [] })
    renderApp("/settings/channels?embedded=1")

    expect(await screen.findByText("No channels yet.")).toBeInTheDocument()
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
  })

  it("shows the mapped error", async () => {
    mockApi({
      "admin.me": me(["channels:read"]),
      "admin.channels.list": () => {
        throw new ApiFail("FORBIDDEN", 403)
      },
    })
    renderApp("/settings/channels?embedded=1")

    expect(
      await screen.findByText("You do not have permission for this action."),
    ).toBeInTheDocument()
  })
})
