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

const channel = {
  id: "chn_main",
  code: "main",
  statementName: "Acme",
  syncPrices: false,
  defaultCurrency: "USD",
  defaultLang: "en",
  isDefault: true,
  currencies: ["USD"],
  langs: ["en", "tr"],
  unpublishedLangs: ["es"],
  timezone: "UTC",
  version: 3,
  domains: [],
}

function open(permissions = ["channels:read", "channels:write"]) {
  const api = mockApi({
    "admin.me": me(permissions),
    "admin.channels.list": () => [channel],
    "admin.channels.get": () => channel,
    "admin.channels.update": () => ({ ok: true, id: "chn_main", version: 4 }),
  })
  renderApp("/settings/languages?embedded=1")
  const saved = async () => {
    await waitFor(() => expect(api.callsTo("admin.channels.update")).toHaveLength(1))
    return api.callsTo("admin.channels.update")[0]?.input
  }
  return { saved, user: userEvent.setup() }
}

const row = async (name: string) => {
  const found = (await screen.findByText(name)).closest("tr")
  if (!found) throw new Error(`no row for ${name}`)
  return within(found)
}

describe("Languages settings", () => {
  it("shows the shop's languages only, with their state", async () => {
    open()
    expect((await row("English")).getByText("Default")).toBeInTheDocument()
    expect((await row("Turkish")).getByText("Published")).toBeInTheDocument()
    const spanish = await row("Spanish")
    expect(spanish.getByText("Not published")).toBeInTheDocument()
    expect(spanish.getByText(/buyers see those in English/)).toBeInTheDocument()
    expect(screen.queryByText("Arabic")).not.toBeInTheDocument()
  })

  it("adds a language hidden from buyers", async () => {
    const { user, saved } = open()
    await user.click(await screen.findByRole("button", { name: "Add language" }))
    await user.type(await screen.findByLabelText("Search languages"), "DEUTSCH")
    await user.click(await screen.findByRole("button", { name: "German" }))
    expect(await saved()).toMatchObject({
      version: 3,
      langs: ["en", "tr"],
      unpublishedLangs: ["es", "de"],
    })
  })

  it("publishes one", async () => {
    const { user, saved } = open()
    await user.click(await screen.findByRole("button", { name: "More for Spanish" }))
    await user.click(await screen.findByRole("menuitem", { name: "Publish" }))
    expect(await saved()).toMatchObject({ langs: ["en", "tr", "es"], unpublishedLangs: [] })
  })

  it("asks before it removes one", async () => {
    const { user, saved } = open()
    await user.click(await screen.findByRole("button", { name: "More for Turkish" }))
    await user.click(await screen.findByRole("menuitem", { name: "Remove" }))
    const dialog = await screen.findByRole("alertdialog")
    await user.click(within(dialog).getByRole("button", { name: "Remove" }))
    expect(await saved()).toMatchObject({ langs: ["en"], unpublishedLangs: ["es"] })
  })

  it("changes nothing without channels:write", async () => {
    open(["channels:read"])
    await row("Turkish")
    expect(screen.queryByRole("button", { name: "Add language" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "More for Turkish" })).not.toBeInTheDocument()
  })
})
