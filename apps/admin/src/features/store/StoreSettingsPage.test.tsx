import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const settings = {
  description: {},
  address: "1 Main St",
  contactEmail: "",
  legalName: "",
  phone: "",
  taxId: "",
  logoMediaId: null,
  logoUrl: null,
}

describe("Store details", () => {
  it("names the shop and leads to where that is changed", async () => {
    mockApi({
      "admin.me": me(["settings:read", "channels:read"]),
      "admin.store.settings.get": () => settings,
      "admin.channels.list": () => [
        {
          id: "chn_1",
          code: "default",
          statementName: "Acme Store",
          defaultCurrency: "USD",
          currencies: ["USD"],
          defaultLang: "en",
          isDefault: true,
        },
      ],
    })
    renderApp("/settings/store?embedded=1")
    expect(await screen.findByText("Acme Store")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Edit name/ })).toHaveAttribute(
      "href",
      expect.stringContaining("/settings/channels/chn_1"),
    )
  })

  it("saves the description, address and contact e-mail without touching the unchanged logo", async () => {
    const api = mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.store.settings.get": () => settings,
      "admin.store.settings.update": (input) => ({
        ...settings,
        ...(input as Partial<typeof settings>),
      }),
    })
    const user = userEvent.setup()
    renderApp("/settings/store?embedded=1")

    expect(await screen.findByRole("heading", { name: "Store details" })).toBeInTheDocument()
    const address = screen.getByLabelText("Store address")
    await user.clear(address)
    await user.type(address, "2 Side St")
    await user.type(screen.getByLabelText(/^Description.*English/), "Fresh coffee")
    await user.type(screen.getByLabelText("Contact email"), "help@shop.test")
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.store.settings.update")[0]?.input).toEqual({
        description: { en: "Fresh coffee" },
        address: "2 Side St",
        contactEmail: "help@shop.test",
        legalName: "",
        phone: "",
        taxId: "",
      }),
    )
  })

  it("uploads a logo in place and selects it", async () => {
    const api = mockApi({
      "admin.me": me(["settings:read", "settings:write", "media:read", "media:write"]),
      "admin.store.settings.get": () => settings,
      "admin.store.settings.update": () => settings,
      "admin.media.list": () => ({ items: [], nextCursor: null }),
      "admin.media.create": () => ({ id: "med_new", uploadUrl: "/upload/med_new", headers: {} }),
      ".upload.med_new": () => ({}),
      "admin.media.confirm": () => ({ status: "ready", reason: null }),
    })
    const user = userEvent.setup()
    renderApp("/settings/store?embedded=1")

    await user.upload(
      await screen.findByLabelText("Upload logo"),
      new File(["x"], "logo.png", { type: "image/png" }),
    )
    const save = screen.getByRole("button", { name: "Save" })
    await waitFor(() => expect(save).toBeEnabled())
    await user.click(save)
    await waitFor(() =>
      expect(api.callsTo("admin.store.settings.update")[0]?.input).toMatchObject({
        logoMediaId: "med_new",
      }),
    )
  })

  it("disables Save until dirty and locks the fieldset while saving", async () => {
    mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.store.settings.get": () => settings,
      "admin.store.settings.update": () => new Promise(() => {}),
    })
    const user = userEvent.setup()
    renderApp("/settings/store?embedded=1")

    const address = await screen.findByLabelText("Store address")
    const save = screen.getByRole("button", { name: "Save" })
    expect(save).toBeDisabled()
    await user.type(address, " x")
    expect(save).toBeEnabled()
    await user.click(save)
    await waitFor(() => expect(address).toBeDisabled())
  })

  it("hides Save without settings:write", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.store.settings.get": () => settings,
    })
    renderApp("/settings/store?embedded=1")

    expect(await screen.findByLabelText("Store address")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
  })
})
