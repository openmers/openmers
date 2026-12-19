import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const customer = {
  id: "cus_1",
  email: "ada@example.com",
  firstName: "Ada",
  lastName: "Lovelace",
  phone: "+15550001",
  state: "active",
  createdAt: 1_700_000_000_000,
  emailBouncedAt: null,
  groups: ["VIP"],
  tags: ["vip"],
  addressCount: 2,
  defaultAddressCount: 1,
  orderCount: 3,
  paidTotal: 12_500,
  currency: "USD",
  lastOrders: [
    { id: "ord_1", number: "1001", placedAt: 1_700_000_000_000, state: "paid", totalGross: 12_500 },
  ],
  deletionRequestedAt: null,
  legalHold: false,
}

function base(
  permissions: string[],
  profile: Record<string, unknown> = customer,
  extra: Record<string, (input: unknown) => unknown> = {},
) {
  return mockApi({
    "admin.me": me(permissions),
    "admin.customers.get": () => ({ customer: profile, manageable: true }),
    "admin.customers.notes.list": () => ({ items: [] }),
    "admin.customers.credit.get": () => ({ balance: 0, currency: "USD", entries: [] }),
    ...extra,
  })
}

const WRITE = ["customers:read", "customers:write"]

describe("CustomerDetail notes", () => {
  it("lists and adds customer notes", async () => {
    const first = {
      id: 1,
      body: "First note",
      pinned: false,
      authorId: 7,
      authorName: "Ada",
      createdAt: 1_700_000_000_000,
      editedAt: null,
      editable: true,
    }
    const notes = [first]
    const api = base(WRITE, customer, {
      "admin.customers.notes.list": () => ({ items: notes }),
      "admin.customers.notes.add": (input) => {
        const note = { ...first, id: 2, body: (input as { body: string }).body }
        notes.push(note)
        return { note }
      },
    })
    const user = userEvent.setup()
    renderApp("/customers/cus_1?embedded=1")

    expect(await screen.findByText("First note")).toBeInTheDocument()
    await user.type(screen.getByRole("textbox", { name: "New note" }), "Call customer")
    await user.click(screen.getByRole("button", { name: "Add note" }))

    expect(await screen.findByText("Call customer")).toBeInTheDocument()
    expect(api.callsTo("admin.customers.notes.add")[0]?.input).toEqual({
      customerId: "cus_1",
      body: "Call customer",
    })
  })
})
