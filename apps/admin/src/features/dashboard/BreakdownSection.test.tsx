import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const range = { from: "2026-12-01", to: "2026-12-07" }
const item = { orders: 2, quantity: 3, returned: 1, sales: 4000, discount: null }

it("groups sales by the picked detail and lists searches without a result", async () => {
  const api = mockApi({
    "admin.me": me(["reports:read"]),
    "admin.reports.breakdown": (input) => {
      const { by } = input as { by: string }
      const name = by === "country" ? "TR" : "Mug"
      return { ...range, by, currencies: [{ currency: "USD", items: [{ ...item, name }] }] }
    },
    "admin.reports.searches": () => ({
      ...range,
      top: [{ term: "red mug", searches: 5, misses: 0 }],
      missed: [{ term: "teapot", searches: 2, misses: 2 }],
    }),
  })
  const user = userEvent.setup()
  renderApp("/reports?embedded=1")
  expect(await screen.findByRole("cell", { name: "Mug" })).toBeInTheDocument()
  expect(await screen.findByRole("cell", { name: "teapot" })).toBeInTheDocument()

  await user.click(screen.getByRole("combobox", { name: "Group sales by" }))
  await user.click(await screen.findByRole("option", { name: "Country" }))
  expect(await screen.findByRole("cell", { name: "Türkiye" })).toBeInTheDocument()
  expect(screen.getByRole("heading", { name: "Sales by country" })).toBeInTheDocument()
  expect(api.callsTo("admin.reports.breakdown").at(-1)?.input).toMatchObject({ by: "country" })
})
