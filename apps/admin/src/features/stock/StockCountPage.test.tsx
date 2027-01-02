import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const row = (n: number, onHand: number) => ({
  variantId: `var_${n}`,
  sku: `MUG-${n}`,
  productName: `Mug ${n}`,
  variantName: "",
  onHand,
  reserved: 0,
  unavailable: 0,
  available: onHand,
  bin: null,
})

describe("StockCountPage", () => {
  it("sends only the counted rows and names the ones to recount", async () => {
    const api = mockApi({
      "admin.me": me(["stock:read", "stock:write"]),
      "admin.stock.locations.list": () => [{ publicId: "loc_1", name: "Depot" }],
      "admin.stock.levels.list": () => ({
        items: [row(1, 7), row(2, 3), row(3, 1)],
        nextCursor: null,
      }),
      "admin.stock.levels.count": () => [
        { ok: true, index: 0, value: { ok: true } },
        { ok: false, index: 1, code: "CONFLICT", message: "stock changed since it was counted" },
      ],
    })
    const user = userEvent.setup()
    renderApp("/stock/count?embedded=1")

    await user.type(await screen.findByLabelText("Counted MUG-1"), "5")
    expect(screen.getByRole("cell", { name: "-2" })).toBeInTheDocument()
    const second = screen.getByLabelText("Counted MUG-2")
    await user.type(second, "x")
    expect(screen.getByRole("button", { name: "Save count (2)" })).toBeDisabled()
    await user.clear(second)
    await user.type(second, "3")
    await user.click(screen.getByRole("button", { name: "Save count (2)" }))

    await waitFor(() =>
      expect(api.callsTo("admin.stock.levels.count")[0]?.input).toEqual({
        locationPublicId: "loc_1",
        items: [
          { variantPublicId: "var_1", counted: 5, expected: 7 },
          { variantPublicId: "var_2", counted: 3, expected: 3 },
        ],
      }),
    )
    expect(await screen.findByText(/MUG-2: stock changed since it was counted/)).toBeInTheDocument()
    expect(screen.getByLabelText("Counted MUG-1")).toHaveValue("")
  })
})
