import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const group = {
  id: "grp_1",
  name: "VIP",
  description: null,
  affectsCommerce: true,
  taxExempt: false,
  memberCount: 2,
  createdAt: 0,
  updatedAt: 1_700_000_000_000,
}

describe("CustomerManualGroups", () => {
  it("edits a manual group's description", async () => {
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.groups.list": () => ({ items: [group] }),
      "admin.customers.groups.smartList": () => ({ items: [] }),
      "admin.customers.groups.rename": () => ({ ok: true, changed: true }),
    })
    const user = userEvent.setup()
    renderApp("/customers/groups?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Edit" }))
    const dialog = await screen.findByRole("dialog", { hidden: true })
    await user.type(within(dialog).getByLabelText("Description"), "Wholesale buyers")
    await user.click(within(dialog).getByLabelText("Tax exempt"))
    await user.click(within(dialog).getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.customers.groups.rename")[0]?.input).toEqual({
        id: "grp_1",
        name: "VIP",
        description: "Wholesale buyers",
        taxExempt: true,
      }),
    )
  })

  it("shows No matching customers when a search returns nothing", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.groups.list": () => ({ items: [group] }),
      "admin.customers.groups.smartList": () => ({ items: [] }),
      "admin.customers.groups.members.list": () => ({ items: [], nextCursor: null }),
      "admin.customers.list": () => ({ items: [], nextCursor: null }),
    })
    const user = userEvent.setup()
    renderApp("/customers/groups?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Members" }))
    const dialog = await screen.findByRole("dialog", { hidden: true })
    await user.type(within(dialog).getByLabelText("Add a customer"), "nobody@example.com")

    expect(await within(dialog).findByText("No matching customers.")).toBeInTheDocument()
  })

  it("hides Edit without customers:write", async () => {
    mockApi({
      "admin.me": me(["customers:read"]),
      "admin.customers.groups.list": () => ({ items: [group] }),
      "admin.customers.groups.smartList": () => ({ items: [] }),
    })
    renderApp("/customers/groups?embedded=1")

    expect(await screen.findByText("VIP")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument()
  })
})
