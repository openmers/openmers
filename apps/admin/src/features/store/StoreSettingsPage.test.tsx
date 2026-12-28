import { screen, waitFor, within } from "@testing-library/react"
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

const lock = { closed: false, message: "", hasPassword: false }

const api = (permissions: string[], more: Parameters<typeof mockApi>[0] = {}) => {
  let saved = settings
  return mockApi({
    "admin.me": me(["settings:read", ...permissions]),
    "admin.store.settings.get": () => saved,
    "admin.store.lock.get": () => lock,
    "admin.store.addresses.get": () => ({ short: false }),
    "admin.store.settings.update": (input) => {
      saved = { ...saved, ...(input as object) }
      return saved
    },
    ...more,
  })
}

describe("Store details", () => {
  it("shows what is set and leads to where the name is changed", async () => {
    api(["channels:read"], {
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
    expect(await screen.findByRole("heading", { level: 1, name: "Acme Store" })).toBeVisible()
    expect(screen.getByText("1 Main St")).toBeInTheDocument()
    expect(screen.getByText("No e-mail · No phone number")).toBeInTheDocument()
    expect(screen.getByText("Open to visitors")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Name, currency and language" })).toHaveAttribute(
      "href",
      expect.stringContaining("/settings/channels/chn_1"),
    )
  })

  it("saves only the part that was opened and goes back to the page", async () => {
    const calls = api(["settings:write"])
    const user = userEvent.setup()
    const { router } = renderApp("/settings/store")
    await user.click(await screen.findByRole("link", { name: "E-mail and phone" }))
    const save = await screen.findByRole("button", { name: "Save" })
    expect(save).toBeDisabled()
    await user.type(screen.getByLabelText("Contact email"), "help@shop.test")
    await user.click(save)
    expect(await screen.findByText("help@shop.test · No phone number")).toBeInTheDocument()
    expect(calls.callsTo("admin.store.settings.update")[0]?.input).toEqual({
      contactEmail: "help@shop.test",
    })
    expect(router.state.location.pathname).toBe("/settings/store")
  })

  it("writes the description in each language of the shop", async () => {
    const calls = api(["settings:write"])
    const user = userEvent.setup()
    renderApp("/settings/store/description")
    await user.type(await screen.findByLabelText("English"), "Fresh coffee")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(calls.callsTo("admin.store.settings.update")[0]?.input).toEqual({
        description: { en: "Fresh coffee" },
      }),
    )
  })

  it("asks before it drops what was typed", async () => {
    api(["settings:write"])
    const user = userEvent.setup()
    renderApp("/settings/store/address")
    await user.type(await screen.findByLabelText("Store address", { selector: "textarea" }), " x")
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    const ask = within(await screen.findByRole("alertdialog"))
    await user.click(ask.getByRole("button", { name: "Cancel" }))
    expect(screen.getByLabelText("Store address", { selector: "textarea" })).toHaveValue(
      "1 Main St x",
    )
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    const again = within(await screen.findByRole("alertdialog"))
    await user.click(again.getByRole("button", { name: "Discard" }))
    await waitFor(() =>
      expect(
        screen.queryByLabelText("Store address", { selector: "textarea" }),
      ).not.toBeInTheDocument(),
    )
  })

  it("uploads a logo in place and selects it", async () => {
    const calls = api(["settings:write", "media:read", "media:write"], {
      "admin.media.list": () => ({ items: [], nextCursor: null }),
      "admin.media.create": () => ({ id: "med_new", uploadUrl: "/upload/med_new", headers: {} }),
      ".upload.med_new": () => ({}),
      "admin.media.confirm": () => ({ status: "ready", reason: null }),
    })
    const user = userEvent.setup()
    renderApp("/settings/store/logo")

    await user.upload(
      await screen.findByLabelText("Upload logo"),
      new File(["x"], "logo.png", { type: "image/png" }),
    )
    const save = screen.getByRole("button", { name: "Save" })
    await waitFor(() => expect(save).toBeEnabled())
    await user.click(save)
    await waitFor(() =>
      expect(calls.callsTo("admin.store.settings.update")[0]?.input).toEqual({
        logoMediaId: "med_new",
      }),
    )
  })

  it("closes the store to visitors", async () => {
    let closed = false
    const calls = api(["settings:write"], {
      "admin.store.lock.get": () => ({ ...lock, closed }),
      "admin.store.lock.update": () => {
        closed = true
        return { ...lock, closed }
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/store/access")
    await user.click(await screen.findByRole("switch", { name: "Closed to visitors" }))
    await user.click(screen.getByRole("button", { name: "Save" }))
    expect(calls.callsTo("admin.store.lock.update")[0]?.input).toEqual({
      closed: true,
      message: "",
    })
    expect(screen.getByText("Closed to visitors")).toBeInTheDocument()
  })

  it("switches products and collections to short addresses", async () => {
    let saved: unknown = { short: false }
    const calls = api(["settings:write"], {
      "admin.store.addresses.get": () => saved,
      "admin.store.addresses.update": (input) => {
        saved = input
        return saved
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/store")
    expect(await screen.findByText("With their section")).toBeInTheDocument()
    await user.click(screen.getByRole("link", { name: "Page addresses" }))
    const short = await screen.findByRole("switch", { name: "Short addresses" })
    const example = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value
    expect(example("Product address")).toMatch(/\/products\/red-mug$/)
    expect(example("Redirected address")).toMatch(/[^s]\/red-mug$/)
    await user.click(short)
    expect(example("Product address")).toMatch(/[^s]\/red-mug$/)
    expect(example("Collection address")).not.toContain("/collections/")
    expect(example("Redirected address")).toMatch(/\/products\/red-mug$/)
    await user.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("Short addresses")).toBeInTheDocument()
    expect(calls.callsTo("admin.store.addresses.update")[0]?.input).toEqual({ short: true })
  })

  it("hides Save without settings:write", async () => {
    api([])
    renderApp("/settings/store/address")
    expect(await screen.findByLabelText("Store address", { selector: "textarea" })).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
  })
})
