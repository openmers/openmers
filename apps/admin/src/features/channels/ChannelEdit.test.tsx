import { toast } from "@openmers/ui"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

const channel = (version = 3) => ({
  id: "chn_main",
  code: "main",
  statementName: null as string | null,
  syncPrices: false,
  defaultCurrency: "USD",
  defaultLang: "en",
  isDefault: true,
  currencies: ["USD"],
  langs: ["en"],
  unpublishedLangs: [],
  timezone: "UTC",
  version,
  domains: [
    { domain: "shop.test", isPrimary: true, secondaryMode: null, defaultLang: null },
    { domain: "www.shop.test", isPrimary: false, secondaryMode: "serve", defaultLang: null },
  ],
})

const WRITE = ["channels:read", "channels:write"]

describe("Channels settings", () => {
  it("lists channels in Settings and opens one", async () => {
    mockApi({
      "admin.me": me(WRITE),
      "admin.channels.list": () => [
        {
          id: "chn_main",
          code: "main",
          defaultCurrency: "USD",
          defaultLang: "en",
          isDefault: true,
        },
      ],
      "admin.channels.get": () => channel(),
    })
    const user = userEvent.setup()
    renderApp("/home?embedded=1")

    const nav = await screen.findByRole("navigation", { name: "Main" })
    await user.click(within(nav).getByRole("link", { name: "Settings" }))
    const settings = await screen.findByRole("navigation", { name: "Settings" })
    await user.click(within(settings).getByRole("link", { name: "Channels" }))
    await user.click(await screen.findByRole("link", { name: "main" }))
    expect(await screen.findByLabelText("Timezone")).toHaveValue("UTC")
  })

  it("saves settings with the loaded version and checks defaults against the lists", async () => {
    const api = mockApi({
      "admin.me": me(WRITE),
      "admin.channels.get": () => channel(),
      "admin.channels.update": () => ({ ok: true, id: "chn_main", version: 4 }),
    })
    const user = userEvent.setup()
    renderApp("/settings/channels/chn_main?embedded=1")

    await user.type(await screen.findByLabelText("Store name"), "Acme Store")
    const currency = await screen.findByLabelText("Default currency")
    await user.clear(currency)
    await user.type(currency, "eur")
    await user.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("Must be one of the currencies.")).toBeInTheDocument()
    expect(api.callsTo("admin.channels.update")).toHaveLength(0)

    const currencies = screen.getByLabelText("Currencies")
    await user.clear(currencies)
    await user.type(currencies, "usd, eur")
    await user.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("Channel saved")).toBeInTheDocument()
    expect(api.callsTo("admin.channels.update")[0]?.input).toEqual({
      id: "chn_main",
      version: 3,
      statementName: "Acme Store",
      syncPrices: false,
      defaultCurrency: "EUR",
      currencies: ["USD", "EUR"],
      defaultLang: "en",
      langs: ["en"],
      timezone: "UTC",
    })
  })

  it("says why a currency change is refused, but not for a stale form", async () => {
    mockApi({
      "admin.me": me(WRITE),
      "admin.channels.get": () => channel(),
      "admin.channels.update": () => {
        throw new ApiFail("CONFLICT", 409)
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/channels/chn_main?embedded=1")

    const save = await screen.findByRole("button", { name: "Save" })
    await user.click(save)
    expect(await screen.findByText(/changed by someone else/)).toBeInTheDocument()
    const currency = screen.getByLabelText("Default currency")
    await user.clear(currency)
    await user.type(currency, "EUR")
    await user.type(screen.getByLabelText("Currencies"), ", EUR")
    await user.click(save)
    expect(await screen.findByText(/default currency cannot change/)).toBeInTheDocument()
  })

  it("adds, makes primary and shows the lock-out refusal on remove", async () => {
    const api = mockApi({
      "admin.me": me(WRITE),
      "admin.channels.get": () => channel(),
      "admin.channels.domains.add": () => ({ ok: true }),
      "admin.channels.domains.setPrimary": () => ({ ok: true }),
      "admin.channels.domains.remove": () => {
        throw new ApiFail("DOMAIN_LOCKED", 409)
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/channels/chn_main?embedded=1")

    await user.type(await screen.findByLabelText("New domain"), "new.test")
    await user.click(screen.getByRole("button", { name: "Add domain" }))
    await vi.waitFor(() =>
      expect(api.callsTo("admin.channels.domains.add")[0]?.input).toEqual({
        id: "chn_main",
        domain: "new.test",
      }),
    )

    await user.click(screen.getByRole("button", { name: "Make primary" }))
    await vi.waitFor(() =>
      expect(api.callsTo("admin.channels.domains.setPrimary")[0]?.input).toEqual({
        id: "chn_main",
        domain: "www.shop.test",
      }),
    )

    await user.click(screen.getByRole("button", { name: "Remove shop.test" }))
    expect(await screen.findByText(/cannot be removed/)).toBeInTheDocument()
  })

  it("shows an empty state when the channel has no domains", async () => {
    mockApi({
      "admin.me": me(WRITE),
      "admin.channels.get": () => ({ ...channel(), domains: [] }),
    })
    renderApp("/settings/channels/chn_main?embedded=1")

    expect(await screen.findByText("No domains yet.")).toBeInTheDocument()
  })

  it("toggles the price sync setting and saves it with the form", async () => {
    const api = mockApi({
      "admin.me": me(WRITE),
      "admin.channels.get": () => channel(),
      "admin.channels.update": () => ({ ok: true, id: "chn_main", version: 4 }),
    })
    const user = userEvent.setup()
    renderApp("/settings/channels/chn_main?embedded=1")

    const toggle = await screen.findByRole("switch", { name: "Sync prices" })
    expect(toggle).not.toBeChecked()
    await user.click(toggle)
    expect(toggle).toBeChecked()
    await user.click(screen.getByRole("button", { name: "Save" }))
    await vi.waitFor(() =>
      expect(api.callsTo("admin.channels.update")[0]?.input).toMatchObject({ syncPrices: true }),
    )
  })

  it("hides write controls without channels:write", async () => {
    mockApi({ "admin.me": me(["channels:read"]), "admin.channels.get": () => channel() })
    renderApp("/settings/channels/chn_main?embedded=1")

    expect(await screen.findByLabelText("Timezone")).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    expect(screen.queryByLabelText("New domain")).not.toBeInTheDocument()
  })
})
