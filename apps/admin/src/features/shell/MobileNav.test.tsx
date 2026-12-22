import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const list = () => ({ items: [], nextCursor: null })

describe("MobileNav", () => {
  it("opens the menu, goes to a page and closes", async () => {
    mockApi({ "admin.me": me(["products:read"]), "admin.products.list": list })
    renderApp("/home")
    const user = userEvent.setup()

    await user.click(await screen.findByRole("button", { name: "Open menu" }))
    const menu = await screen.findByRole("dialog", { name: "Menu" })
    await user.click(within(menu).getByRole("link", { name: "Products" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("stays open on Settings and lists its entries", async () => {
    mockApi({ "admin.me": me(["audit:read", "outbox:read"]), "admin.audit.list": list })
    renderApp("/home")
    const user = userEvent.setup()

    await user.click(await screen.findByRole("button", { name: "Open menu" }))
    const menu = await screen.findByRole("dialog", { name: "Menu" })
    await user.click(within(menu).getByRole("link", { name: "Settings" }))

    expect(await within(menu).findByRole("link", { name: "Outbox" })).toBeInTheDocument()
  })
})
