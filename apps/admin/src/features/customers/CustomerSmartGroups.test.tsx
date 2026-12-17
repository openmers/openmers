import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const rule = { all: [{ field: "orders_count", op: ">=", value: 1 }] }
const group = {
  id: "cgr_1",
  name: "VIP",
  description: "Wholesale buyers",
  affectsCommerce: false,
  rule,
  ruleVersion: 0,
  memberCount: 2,
  createdAt: 0,
  updatedAt: 1_700_000_000_000,
}

describe("CustomerSmartGroups", () => {
  it("shows the description and sends it on update", async () => {
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.groups.list": () => ({ items: [] }),
      "admin.customers.groups.smartList": () => ({ items: [group] }),
      "admin.customers.groups.smartUpdate": () => ({ ok: true, changed: true }),
    })
    const user = userEvent.setup()
    renderApp("/customers/groups?embedded=1")

    expect(await screen.findByText("Wholesale buyers")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Edit rule" }))
    const dialog = await screen.findByRole("dialog", { hidden: true })
    const description = within(dialog).getByLabelText("Description")
    await user.clear(description)
    await user.type(description, "Updated note")
    await user.click(within(dialog).getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.customers.groups.smartUpdate")[0]?.input).toEqual({
        id: "cgr_1",
        name: "VIP",
        description: "Updated note",
        rule,
      }),
    )
  })

  it("sends the description on create", async () => {
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.groups.list": () => ({ items: [] }),
      "admin.customers.groups.smartList": () => ({ items: [] }),
      "admin.customers.groups.smartCreate": () => ({ ok: true, id: "cgr_2" }),
    })
    const user = userEvent.setup()
    renderApp("/customers/groups?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New smart group" }))
    const dialog = await screen.findByRole("dialog", { hidden: true })
    await user.type(within(dialog).getByLabelText("Name"), "New buyers")
    await user.type(within(dialog).getByLabelText("Description"), "Recently added")
    await user.click(within(dialog).getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.customers.groups.smartCreate")[0]?.input).toEqual({
        name: "New buyers",
        description: "Recently added",
        rule,
      }),
    )
  })
})
