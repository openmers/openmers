import { toast } from "@openmers/ui"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

const channels = () => [
  { id: "chn_main", code: "main", defaultCurrency: "USD", defaultLang: "en", isDefault: true },
  { id: "chn_other", code: "other", defaultCurrency: "EUR", defaultLang: "de", isDefault: false },
]

const detail = (overrides: Record<string, unknown> = {}) => ({
  code: "color",
  private: false,
  translations: [
    { lang: "en", name: "Color" },
    { lang: "fr", name: "Couleur" },
  ],
  channelIds: ["chn_main"],
  createdAt: 0,
  updatedAt: 0,
  values: [],
  ...overrides,
})

const WRITE = ["products:read", "products:write", "channels:read"]

describe("FacetCreate", () => {
  it("creates a facet with the names that were written", async () => {
    const api = mockApi({
      "admin.me": me(WRITE),
      "admin.channels.list": channels,
      "admin.facets.create": () => ({ ok: true, code: "color" }),
      "admin.facets.get": () => detail(),
    })
    const user = userEvent.setup()
    renderApp("/settings/facets/new?embedded=1")

    await user.type(await screen.findByLabelText("Code"), "color")
    await user.type(await screen.findByLabelText("Name (English)"), "Color")
    await user.type(await screen.findByLabelText("Name (Turkish)"), "Renk")
    await user.click(screen.getByLabelText("Private"))
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() => expect(api.callsTo("admin.facets.create")).toHaveLength(1))
    expect(api.callsTo("admin.facets.create")[0]?.input).toEqual({
      code: "color",
      private: true,
      translations: [
        { lang: "en", name: "Color" },
        { lang: "tr", name: "Renk" },
      ],
    })
  })
})

describe("FacetEdit", () => {
  it("links name errors to every language input and announces them", async () => {
    mockApi({
      "admin.me": me(WRITE),
      "admin.channels.list": channels,
      "admin.facets.get": () => detail(),
    })
    const user = userEvent.setup()
    renderApp("/settings/facets/color?embedded=1")

    const name = await screen.findByLabelText("Name (English)")
    await user.clear(name)
    await user.click(screen.getByRole("button", { name: "Save" }))

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveAttribute("id", "names-error")
    expect(name).toHaveAttribute("aria-describedby", "names-error")
    expect(screen.getByLabelText("Name (French)")).toHaveAttribute(
      "aria-describedby",
      "names-error",
    )
  })

  it("sends every stored language back on save", async () => {
    const api = mockApi({
      "admin.me": me(WRITE),
      "admin.channels.list": channels,
      "admin.facets.get": () => detail(),
      "admin.facets.update": () => ({ ok: true, code: "color" }),
    })
    const user = userEvent.setup()
    renderApp("/settings/facets/color?embedded=1")

    const name = await screen.findByLabelText("Name (English)")
    await user.clear(name)
    await user.type(name, "Colour")
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() => expect(api.callsTo("admin.facets.update")).toHaveLength(1))
    expect(api.callsTo("admin.facets.update")[0]?.input).toEqual({
      code: "color",
      patch: {
        code: "color",
        private: false,
        translations: [
          { lang: "en", name: "Colour" },
          { lang: "fr", name: "Couleur" },
        ],
      },
    })
    expect(api.callsTo("admin.facets.setChannels")).toHaveLength(0)
  })

  it("replaces the channel set only when it changed", async () => {
    const api = mockApi({
      "admin.me": me(WRITE),
      "admin.channels.list": channels,
      "admin.facets.get": () => detail(),
      "admin.facets.update": () => ({ ok: true, code: "color" }),
      "admin.facets.setChannels": () => ({
        ok: true,
        code: "color",
        channelIds: ["chn_main", "chn_other"],
      }),
    })
    const user = userEvent.setup()
    renderApp("/settings/facets/color?embedded=1")

    await screen.findByLabelText("Name (English)")
    await user.click(await screen.findByRole("checkbox", { name: "other" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() => expect(api.callsTo("admin.facets.setChannels")).toHaveLength(1))
    expect(api.callsTo("admin.facets.setChannels")[0]?.input).toEqual({
      code: "color",
      channelIds: ["chn_main", "chn_other"],
    })
  })

  it("hides write controls without products:write", async () => {
    mockApi({
      "admin.me": me(["products:read"]),
      "admin.facets.get": () => detail(),
    })
    renderApp("/settings/facets/color?embedded=1")

    expect(await screen.findByLabelText("Code")).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Add value" })).not.toBeInTheDocument()
  })
})

describe("facet length limits", () => {
  it("caps facet code and name inputs at the contract limits", async () => {
    mockApi({
      "admin.me": me(WRITE),
      "admin.channels.list": channels,
      "admin.facets.get": () => detail(),
    })
    renderApp("/settings/facets/color?embedded=1")

    expect(await screen.findByLabelText("Code")).toHaveAttribute("maxLength", "64")
    expect(screen.getByLabelText("Name (English)")).toHaveAttribute("maxLength", "200")
  })

  it("links facet value errors to inputs and announces them", async () => {
    mockApi({
      "admin.me": me(WRITE),
      "admin.channels.list": channels,
      "admin.facets.get": () => detail(),
    })
    const user = userEvent.setup()
    renderApp("/settings/facets/color?embedded=1")

    await user.click(await screen.findByRole("link", { name: "Add value" }))
    const code = await waitFor(() => {
      const element = document.getElementById("value-code")
      if (!element) throw new Error("value-code not rendered")
      return element
    })
    expect(code).toHaveAttribute("maxLength", "64")
    const name = document.getElementById("value-name-en")
    expect(name).toHaveAttribute("maxLength", "200")

    await user.click(screen.getByRole("button", { name: "Create" }))

    await screen.findByText("Code is required.")
    const codeAlert = document.getElementById("value-code-error")
    expect(codeAlert).toHaveAttribute("role", "alert")
    expect(codeAlert).toHaveTextContent("Code is required.")
    expect(code).toHaveAttribute("aria-invalid", "true")
    expect(code).toHaveAttribute("aria-describedby", "value-code-error")

    const nameAlert = document.getElementById("value-names-error")
    expect(nameAlert).toHaveAttribute("role", "alert")
    expect(name).toHaveAttribute("aria-invalid", "true")
    expect(name).toHaveAttribute("aria-describedby", "value-names-error")
  })

  it("opens a value from its row, changes its name and shows the new one", async () => {
    let saved = "Red"
    const api = mockApi({
      "admin.me": me(WRITE),
      "admin.channels.list": channels,
      "admin.facets.get": () =>
        detail({
          values: [
            { code: "red", translations: [{ lang: "en", name: saved }], channelIds: ["chn_main"] },
          ],
        }),
      "admin.facets.values.update": () => {
        saved = "Reddish"
        return { ok: true, code: "red" }
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/facets/color?embedded=1")
    await user.click(await screen.findByRole("link", { name: "Red" }))
    const name = await screen.findByLabelText("Name (English)")
    await user.type(name, "dish")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.facets.values.update")[0]?.input).toMatchObject({
        facetCode: "color",
        code: "red",
      }),
    )
    expect(api.callsTo("admin.facets.values.setChannels")).toHaveLength(0)
    expect(await screen.findByRole("link", { name: "Reddish" })).toBeInTheDocument()
  })
})
