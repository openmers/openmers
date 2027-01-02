import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const base = {
  "admin.me": me(["settings:read", "settings:write", "stock:read"]),
  "admin.backInStock.settings.get": () => ({ enabled: false }),
  "admin.backInStock.settings.update": (input: unknown) => ({
    enabled: (input as { enabled: boolean }).enabled,
  }),
  "admin.backInStock.subscriptions.demand": () => ({
    items: [{ variantId: "v1", productId: "p1", sku: "TEE-RED-M", name: "Red tee", waiting: 7 }],
    nextCursor: null,
  }),
}

describe("Back-in-stock settings", () => {
  it("turns alerts on and lists waiting shoppers per variant", async () => {
    let enabled = false
    const api = mockApi({
      ...base,
      "admin.backInStock.settings.get": () => ({ enabled }),
      "admin.backInStock.settings.update": () => {
        enabled = true
        return { enabled }
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/back-in-stock?embedded=1")

    const toggle = await screen.findByRole("switch", { name: "Enable back-in-stock alerts" })
    expect(toggle).not.toBeChecked()
    expect(screen.getByText(/Alerts are off/)).toBeInTheDocument()
    expect(api.callsTo("admin.backInStock.subscriptions.demand")).toHaveLength(0)
    await user.click(toggle)

    expect(await screen.findByRole("cell", { name: "TEE-RED-M" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Red tee" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "7" })).toBeInTheDocument()

    await waitFor(() =>
      expect(api.callsTo("admin.backInStock.settings.update")[0]?.input).toEqual({
        enabled: true,
      }),
    )
  })

  it("loads the next page of waiting shoppers with the returned cursor", async () => {
    const api = mockApi({
      ...base,
      "admin.backInStock.settings.get": () => ({ enabled: true }),
      "admin.backInStock.subscriptions.demand": (input: unknown) =>
        (input as { cursor?: string }).cursor === "p2"
          ? {
              items: [
                { variantId: "v2", productId: "p2", sku: "CAP-BLK", name: "Black cap", waiting: 3 },
              ],
              nextCursor: null,
            }
          : {
              items: [
                { variantId: "v1", productId: "p1", sku: "TEE-RED-M", name: "Red tee", waiting: 7 },
              ],
              nextCursor: "p2",
            },
    })
    const user = userEvent.setup()
    renderApp("/settings/back-in-stock?embedded=1")

    expect(await screen.findByRole("cell", { name: "TEE-RED-M" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Load more" }))
    expect(await screen.findByRole("cell", { name: "CAP-BLK" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "TEE-RED-M" })).toBeInTheDocument()
    expect(api.callsTo("admin.backInStock.subscriptions.demand")[1]?.input).toEqual({
      cursor: "p2",
      limit: 50,
    })
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument()
  })

  it("is read-only without settings:write and hides demand without stock:read", async () => {
    const api = mockApi({ ...base, "admin.me": me(["settings:read"]) })
    renderApp("/settings/back-in-stock?embedded=1")

    expect(
      await screen.findByRole("switch", { name: "Enable back-in-stock alerts" }),
    ).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    expect(screen.queryByText("Waiting shoppers")).not.toBeInTheDocument()
    expect(api.callsTo("admin.backInStock.subscriptions.demand")).toHaveLength(0)
  })
})
