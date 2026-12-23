import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const levels = [
  {
    location: "loc_1",
    onHand: 5,
    reserved: 1,
    safety: 0,
    damaged: 0,
    quality: 0,
    bin: null,
    incoming: 0,
    available: 4,
    version: 1,
  },
]

describe("VariantStockPage", () => {
  it("shows levels and sends the signed delta, then refreshes", async () => {
    const api = mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.levels.get": () => levels,
      "admin.stock.levels.adjust": () => ({ ok: true }),
    })
    const user = userEvent.setup()
    renderApp("/settings/stock/var_1?embedded=1")

    expect(await screen.findByRole("cell", { name: "loc_1" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "4" })).toBeInTheDocument()

    await user.type(screen.getByLabelText("Delta"), "-3")
    await user.click(screen.getByRole("button", { name: "Adjust stock" }))

    await waitFor(() =>
      expect(api.callsTo("admin.stock.levels.adjust")[0]?.input).toEqual({
        variantPublicId: "var_1",
        locationPublicId: "loc_1",
        delta: -3,
        reason: "correction",
      }),
    )
    await waitFor(() =>
      expect(api.callsTo("admin.stock.levels.get").length).toBeGreaterThanOrEqual(2),
    )
  })

  it("moves unreserved units to another warehouse", async () => {
    const place = (publicId: string, name: string) => ({ publicId, name })
    const api = mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.levels.get": () => levels,
      "admin.stock.locations.list": () => [place("loc_1", "Depot"), place("loc_2", "Shop")],
      "admin.stock.levels.transfer": () => ({ ok: true }),
    })
    const user = userEvent.setup()
    renderApp("/settings/stock/var_1?embedded=1")

    expect(await screen.findByRole("cell", { name: "Depot" })).toBeInTheDocument()
    const move = screen.getByRole("button", { name: "Move stock" })
    await user.type(screen.getByLabelText("Quantity"), "5")
    // one of the five is reserved
    expect(move).toBeDisabled()
    await user.clear(screen.getByLabelText("Quantity"))
    await user.type(screen.getByLabelText("Quantity"), "4")
    await user.click(move)
    await waitFor(() =>
      expect(api.callsTo("admin.stock.levels.transfer")[0]?.input).toEqual({
        variantPublicId: "var_1",
        fromLocationPublicId: "loc_1",
        toLocationPublicId: "loc_2",
        quantity: 4,
      }),
    )
  })

  it("marks an invalid delta and links the error hint", async () => {
    mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.levels.get": () => levels,
    })
    const user = userEvent.setup()
    renderApp("/settings/stock/var_1?embedded=1")

    const delta = await screen.findByLabelText("Delta")
    expect(delta).not.toHaveAttribute("aria-invalid")
    expect(delta).not.toHaveAttribute("aria-describedby")

    await user.type(delta, "0")

    expect(delta).toHaveAttribute("aria-invalid", "true")
    expect(delta).toHaveAttribute("aria-describedby", "stock-delta-error")
    expect(screen.getByText("Enter a whole number other than zero.")).toHaveAttribute(
      "id",
      "stock-delta-error",
    )
    expect(screen.getByRole("button", { name: "Adjust stock" })).toBeDisabled()
  })

  it("hides the adjust form without stock:write", async () => {
    mockApi({
      "admin.me": me(["stock:read"]),
      "admin.stock.levels.get": () => levels,
    })
    renderApp("/settings/stock/var_1?embedded=1")

    expect(await screen.findByRole("cell", { name: "loc_1" })).toBeInTheDocument()
    expect(screen.queryByLabelText("Delta")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Adjust stock" })).not.toBeInTheDocument()
  })

  it("holds units back, names the shelf and shows the history", async () => {
    const api = mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.levels.get": () => levels,
      "admin.stock.levels.set": () => ({ ok: true }),
      "admin.stock.levels.history": () => ({
        items: [
          {
            id: "2",
            at: 1_700_000_000_000,
            kind: "sale",
            location: "loc_1",
            onHand: -2,
            reserved: -2,
            unavailable: 0,
            reason: null,
            note: null,
            actorType: null,
            actorName: null,
            order: { publicId: "ord_1", number: "1007" },
            stockOrder: null,
          },
          {
            id: "1",
            at: 1_700_000_000_000,
            kind: "adjustment",
            location: "loc_1",
            onHand: 7,
            reserved: 0,
            unavailable: 0,
            reason: "received",
            note: "Second box",
            actorType: "admin",
            actorName: "Ada",
            order: null,
            stockOrder: null,
          },
        ],
        nextCursor: null,
      }),
    })
    const user = userEvent.setup()
    renderApp("/settings/stock/var_1?embedded=1")

    expect(await screen.findByRole("link", { name: "1007" })).toBeInTheDocument()
    expect(screen.getByText("Second box")).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "+7" })).toBeInTheDocument()

    const damaged = screen.getByLabelText("Damaged")
    await user.clear(damaged)
    await user.type(damaged, "2")
    await user.type(screen.getByLabelText("Shelf or bin"), "A-12")
    await user.click(screen.getByRole("button", { name: "Save held stock" }))
    await waitFor(() =>
      expect(api.callsTo("admin.stock.levels.set")[0]?.input).toEqual({
        variantPublicId: "var_1",
        locationPublicId: "loc_1",
        safety: 0,
        damaged: 2,
        quality: 0,
        bin: "A-12",
      }),
    )
  })
})
