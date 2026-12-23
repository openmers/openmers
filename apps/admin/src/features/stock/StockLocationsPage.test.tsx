import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const locations = [
  {
    publicId: "loc_1",
    name: "Istanbul Depot",
    city: "Istanbul",
    countryCode: "TR",
    active: true,
    pickupEnabled: true,
    channelPriority: 1,
  },
  {
    publicId: "loc_2",
    name: "Berlin Depot",
    city: "Berlin",
    countryCode: "DE",
    active: false,
    pickupEnabled: false,
    channelPriority: null,
  },
]

describe("StockLocationsPage", () => {
  it("lists locations", async () => {
    const api = mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.locations.list": () => locations,
    })
    renderApp("/settings/stock?embedded=1")

    expect(await screen.findByRole("cell", { name: "Istanbul Depot" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Berlin Depot" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "DE" })).toBeInTheDocument()
    expect(api.callsTo("admin.stock.locations.list")).toHaveLength(1)
  })

  it("creates a location with the contract fields", async () => {
    const api = mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.locations.list": () => locations,
      "admin.stock.locations.create": () => ({ ok: true, publicId: "loc_3" }),
    })
    const user = userEvent.setup()
    renderApp("/settings/stock?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Create location" }))
    const dialog = await screen.findByRole("dialog", { hidden: true })
    expect(within(dialog).getByLabelText("Name")).toHaveAttribute("maxLength", "200")
    expect(within(dialog).getByLabelText("Address line 1")).toHaveAttribute("maxLength", "200")
    expect(within(dialog).getByLabelText("Postal code")).toHaveAttribute("maxLength", "20")
    expect(within(dialog).getByLabelText("Country code")).toHaveAttribute("maxLength", "2")
    await user.type(within(dialog).getByLabelText("Name"), "Ankara Depot")
    await user.type(within(dialog).getByLabelText("City"), "Ankara")
    await user.type(within(dialog).getByLabelText("Country code"), "tr")
    await user.click(within(dialog).getByRole("button", { name: "Create location" }))

    await waitFor(() =>
      expect(api.callsTo("admin.stock.locations.create")[0]?.input).toMatchObject({
        name: "Ankara Depot",
        city: "Ankara",
        countryCode: "TR",
        active: true,
        pickupEnabled: false,
      }),
    )
  })

  it("keeps Create location disabled until a name is entered", async () => {
    mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.locations.list": () => locations,
    })
    const user = userEvent.setup()
    renderApp("/settings/stock?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Create location" }))
    const dialog = await screen.findByRole("dialog", { hidden: true })
    const submit = within(dialog).getByRole("button", { name: "Create location" })
    expect(submit).toBeDisabled()
    await user.type(within(dialog).getByLabelText("Name"), "   ")
    expect(submit).toBeDisabled()
    await user.type(within(dialog).getByLabelText("Name"), "Ankara")
    expect(submit).toBeEnabled()
  })

  it("shows the required name error only after blur and links it to the input", async () => {
    mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.locations.list": () => locations,
    })
    const user = userEvent.setup()
    renderApp("/settings/stock?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Create location" }))
    const dialog = await screen.findByRole("dialog", { hidden: true })
    const name = within(dialog).getByLabelText("Name")
    expect(within(dialog).queryByText("Name is required.")).not.toBeInTheDocument()
    await user.click(name)
    await user.tab()
    const alert = await within(dialog).findByRole("alert")
    expect(alert).toHaveTextContent("Name is required.")
    expect(alert).toHaveAttribute("id", "name-error")
    expect(name).toHaveAttribute("aria-invalid", "true")
    expect(name).toHaveAttribute("aria-describedby", "name-error")
  })

  it("renames a location from the row action", async () => {
    const api = mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.locations.list": () => locations,
      "admin.stock.locations.rename": () => ({ ok: true, changed: true }),
    })
    const user = userEvent.setup()
    renderApp("/settings/stock?embedded=1")

    const buttons = await screen.findAllByRole("button", { name: "Rename" })
    const first = buttons[0]
    if (!first) throw new Error("expected a rename button")
    await user.click(first)
    const dialog = await screen.findByRole("dialog", { hidden: true })
    const name = within(dialog).getByLabelText("Name")
    expect(name).toHaveAttribute("maxLength", "200")
    expect(within(dialog).queryByText("Name is required.")).not.toBeInTheDocument()
    await user.clear(name)
    await user.tab()
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Name is required.")
    expect(name).toHaveAttribute("aria-invalid", "true")
    expect(name).toHaveAttribute("aria-describedby", "location-rename-error")
    await user.type(name, "Ankara Depot")
    await user.click(within(dialog).getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.stock.locations.rename")[0]?.input).toEqual({
        publicId: "loc_1",
        name: "Ankara Depot",
      }),
    )
  })

  it("deletes a location after a confirmation and shows why it could not", async () => {
    const api = mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.locations.list": () => locations,
      "admin.stock.locations.delete": () => {
        throw new ApiFail("CONFLICT", 409, "this location still has stock")
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/stock?embedded=1")

    const [first] = await screen.findAllByRole("button", { name: "Delete" })
    await user.click(first as HTMLElement)
    const dialog = await screen.findByRole("alertdialog", { hidden: true })
    expect(api.callsTo("admin.stock.locations.delete")).toHaveLength(0)
    await user.click(within(dialog).getByRole("button", { name: "Delete" }))

    await waitFor(() =>
      expect(api.callsTo("admin.stock.locations.delete")[0]?.input).toEqual({ publicId: "loc_1" }),
    )
    expect(await screen.findByText("This location still has stock.")).toBeInTheDocument()
  })

  it("saves the channel low-stock threshold from settings", async () => {
    const api = mockApi({
      "admin.me": me(["stock:read", "settings:read", "settings:write"]),
      "admin.stock.locations.list": () => locations,
      "admin.stock.settings.get": () => ({ lowStockThreshold: 5 }),
      "admin.stock.settings.update": (input) => ({
        lowStockThreshold: (input as { lowStockThreshold: number }).lowStockThreshold,
      }),
    })
    const user = userEvent.setup()
    renderApp("/settings/stock?embedded=1")

    const field = await screen.findByLabelText("Low-stock threshold")
    expect(field).toHaveAttribute("maxLength", "9")
    await user.clear(field)
    await user.type(field, "8")
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.stock.settings.update")[0]?.input).toEqual({
        lowStockThreshold: 8,
      }),
    )
  })

  it("hides Create location without stock:write", async () => {
    mockApi({
      "admin.me": me(["stock:read"]),
      "admin.stock.locations.list": () => locations,
    })
    renderApp("/settings/stock?embedded=1")

    expect(await screen.findByRole("cell", { name: "Istanbul Depot" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Create location" })).not.toBeInTheDocument()
  })
})
