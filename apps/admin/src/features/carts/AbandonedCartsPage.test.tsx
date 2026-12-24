import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

describe("AbandonedCartsPage", () => {
  it("lists abandoned carts with e-mail, items, total and reminder state, and pages", async () => {
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.carts.abandonedList": () => ({
        items: [
          {
            cartId: "cart_1",
            email: "guest@example.com",
            itemCount: 3,
            total: 4500,
            currency: "USD",
            updatedAt: 0,
            reminderSentAt: null,
            canRemind: true,
            lines: [{ name: "Mug", quantity: 3 }],
          },
          {
            cartId: "cart_2",
            email: null,
            itemCount: 1,
            total: 100,
            currency: "USD",
            updatedAt: 0,
            reminderSentAt: 0,
            canRemind: false,
            lines: [],
          },
        ],
        nextCursor: "0:2",
      }),
      "admin.carts.remind": () => ({ ok: true }),
    })
    const user = userEvent.setup()
    renderApp("/carts/abandoned?embedded=1")
    expect(await screen.findByRole("cell", { name: "guest@example.com" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Guest" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "$45.00" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Not sent" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Mug × 3" })).toBeInTheDocument()

    // only the first cart's owner may be written to
    await user.click(screen.getByRole("button", { name: "Send reminder" }))
    await waitFor(() =>
      expect(api.callsTo("admin.carts.remind").map((call) => call.input)).toEqual([
        { cartId: "cart_1" },
      ]),
    )

    await user.click(screen.getByRole("button", { name: "Next" }))
    await waitFor(() =>
      expect(api.callsTo("admin.carts.abandonedList").at(-1)?.input).toEqual({
        cursor: "0:2",
        limit: 20,
      }),
    )
  })
})
