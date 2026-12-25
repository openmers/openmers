import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const NOW = 1_700_000_000_000
const ALL = ["promotions:read", "promotions:write", "prices:read", "prices:write", "themes:write"]

const launch = (change = {}) => ({
  publicId: "lch_1",
  name: "Winter sale",
  status: "draft",
  startsAt: null,
  endsAt: null,
  promotions: [{ publicId: "prm_1", name: "Ten percent" }],
  priceLists: [],
  theme: {},
  createdAt: NOW,
  updatedAt: NOW,
  ...change,
})

const handlers = (permissions = ALL) => ({
  "admin.me": me(permissions),
  "admin.promotions.list": () => ({
    items: [
      { publicId: "prm_1", name: "Ten percent", enabled: true, startsAt: null, endsAt: null },
    ],
    nextCursor: null,
  }),
  "admin.priceLists.list": () => [
    { publicId: "pl_base", name: "Main", currency: "USD", type: "base", status: "active" },
    { publicId: "pl_sale", name: "Winter", currency: "USD", type: "sale", status: "expired" },
  ],
  "admin.launches.get": () => launch(),
  "admin.launches.list": () => ({ items: [] }),
})

describe("LaunchPage", () => {
  it("saves a new launch as a draft", async () => {
    const api = mockApi({ ...handlers(), "admin.launches.create": () => launch() })
    const user = userEvent.setup()
    renderApp("/launches/new?embedded=1")
    await user.type(await screen.findByLabelText("Name"), "Winter sale")
    await user.click(screen.getByRole("checkbox", { name: "Ten percent" }))
    await user.click(screen.getByRole("checkbox", { name: "Winter (USD)" }))
    // Base prices always hold, so they cannot wait for a launch.
    expect(screen.queryByRole("checkbox", { name: /Main/ })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText("Starts at"), "2030-01-10T09:00")
    expect(screen.getByText(/are live now/)).toBeInTheDocument()
    await user.type(screen.getByLabelText("Ends at"), "2030-01-09T09:00")
    await user.type(screen.getByLabelText("Primary color"), "#aa0000")
    await user.click(screen.getByRole("button", { name: "Save draft" }))
    expect(await screen.findByText("The end must be after the start.")).toBeInTheDocument()
    expect(api.callsTo("admin.launches.create")).toHaveLength(0)

    await user.clear(screen.getByLabelText("Ends at"))
    await user.click(screen.getByRole("button", { name: "Save draft" }))
    expect(await screen.findByText(/Choose when it ends/)).toBeInTheDocument()
    await user.click(screen.getByRole("combobox", { name: "Type" }))
    await user.click(await screen.findByRole("option", { name: "The changes stay" }))
    expect(screen.queryByLabelText("Ends at")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "See the colors in the shop" })).toHaveAttribute(
      "href",
      expect.stringContaining("?om_colors=primary-aa0000"),
    )
    await user.click(screen.getByRole("button", { name: "Save draft" }))
    await waitFor(() =>
      expect(api.callsTo("admin.launches.create")[0]?.input).toEqual({
        name: "Winter sale",
        startsAt: new Date("2030-01-10T09:00").getTime(),
        endsAt: null,
        promotions: ["prm_1"],
        priceLists: ["pl_sale"],
        theme: { primaryColor: "#aa0000" },
      }),
    )
    expect(await screen.findByRole("button", { name: "Schedule" })).toBeInTheDocument()
  })

  it("schedules a saved draft after saying what will happen", async () => {
    let status = "draft"
    const api = mockApi({
      ...handlers(),
      "admin.launches.get": () => launch({ status, updatedAt: status === "draft" ? NOW : NOW + 1 }),
      "admin.launches.schedule": () => {
        status = "active"
        return launch({ status })
      },
    })
    const user = userEvent.setup()
    renderApp("/launches/lch_1?embedded=1")
    await user.click(await screen.findByRole("button", { name: "Schedule" }))
    const dialog = within(await screen.findByRole("alertdialog"))
    expect(dialog.getByText("It goes live now. Its changes stay until you end it.")).toBeVisible()
    await user.click(dialog.getByRole("button", { name: "Schedule" }))
    expect(await screen.findByRole("button", { name: "End now" })).toBeInTheDocument()
    expect(api.callsTo("admin.launches.schedule")).toHaveLength(1)
    expect(screen.getByLabelText("Starts at")).toBeDisabled()
  })

  it("saves a scheduled launch in place, and asks before that makes it live", async () => {
    const start = 4_000_000_000_000
    const planned = launch({ status: "scheduled", startsAt: start })
    const other = launch({
      publicId: "lch_2",
      name: "New year",
      status: "scheduled",
      startsAt: start,
    })
    const api = mockApi({
      ...handlers(),
      "admin.launches.get": () => planned,
      "admin.launches.list": () => ({ items: [planned, other] }),
      "admin.launches.update": () => planned,
    })
    const user = userEvent.setup()
    renderApp("/launches/lch_1?embedded=1")
    const calendar = within(await screen.findByRole("list", { name: "Launches on the calendar" }))
    expect(await calendar.findByText("New year")).toBeInTheDocument()
    expect(calendar.getAllByRole("listitem")).toHaveLength(2)

    await user.clear(screen.getByLabelText("Starts at"))
    await user.click(screen.getByRole("button", { name: "Save" }))
    const dialog = within(await screen.findByRole("alertdialog"))
    expect(dialog.getByText("It goes live now.")).toBeVisible()
    expect(api.callsTo("admin.launches.update")).toHaveLength(0)
    await user.click(dialog.getByRole("button", { name: "Schedule" }))
    await waitFor(() => expect(api.callsTo("admin.launches.update")).toHaveLength(1))
  })

  it("renames a live launch and shows what the shop sold during it", async () => {
    const active = launch({ status: "active", startsAt: NOW })
    const totals = { orderCount: 3, gross: 4500, refundedAmount: 0 }
    const sales = { currency: "USD", current: totals, previous: totals, days: [] }
    const api = mockApi({
      ...handlers([...ALL, "reports:read"]),
      "admin.launches.get": () => active,
      "admin.launches.update": () => active,
      "admin.reports.overview": () => ({ from: "", to: "", currencies: [sales] }),
    })
    const user = userEvent.setup()
    renderApp("/launches/lch_1?embedded=1")
    expect(await screen.findByText("$45.00")).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Ten percent" })).toBeDisabled()
    await user.type(screen.getByLabelText("Name"), " 2")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.launches.update")[0]?.input).toEqual({
        publicId: "lch_1",
        name: "Winter sale 2",
        endsAt: null,
      }),
    )
  })

  it("offers both kinds of launch while there is none", async () => {
    mockApi(handlers())
    const user = userEvent.setup()
    renderApp("/launches?embedded=1")
    expect(await screen.findByText("No launches yet")).toBeInTheDocument()
    await user.click(screen.getByRole("link", { name: "Schedule a change that stays" }))
    expect(await screen.findByRole("combobox", { name: "Type" })).toHaveTextContent(
      "The changes stay",
    )
  })

  it("offers to keep one that would end by itself, and only shows it without write access", async () => {
    const active = launch({ status: "active", startsAt: NOW, endsAt: 4_000_000_000_000 })
    mockApi({ ...handlers(), "admin.launches.get": () => active })
    const { unmount } = renderApp("/launches/lch_1?embedded=1")
    expect(await screen.findByRole("button", { name: "Keep for good" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument()
    unmount()

    mockApi({ ...handlers(["promotions:read"]), "admin.launches.get": () => active })
    renderApp("/launches/lch_1?embedded=1")
    expect(await screen.findByText("Live")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "End now" })).not.toBeInTheDocument()
  })
})
