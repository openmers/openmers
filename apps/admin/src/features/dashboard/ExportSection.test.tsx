import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const range = { from: "2026-12-01", to: "2026-12-07" }
const empty = () => ({ ...range, currencies: [] })

function setup() {
  return mockApi({
    "admin.me": me(["reports:read"]),
    "admin.reports.overview": empty,
    "admin.reports.topProducts": empty,
    "admin.reports.taxSummary": empty,
    "admin.reports.lowStock": () => ({ threshold: 5, items: [] }),
    "admin.reports.topCustomers": empty,
    "admin.reports.paymentMethods": empty,
    "admin.reports.newReturning": empty,
    "admin.reports.export": () => ({ queued: true }),
  })
}

describe("ExportSection", () => {
  it("offers low stock without a range and queues it", async () => {
    const api = setup()
    const user = userEvent.setup()
    renderApp("/home?embedded=1")
    await user.click(await screen.findByRole("combobox", { name: "Export data" }))
    await user.click(await screen.findByRole("option", { name: "Low stock" }))
    expect(screen.queryByLabelText("Export from day")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Export" }))
    await waitFor(() =>
      expect(api.callsTo("admin.reports.export").at(-1)?.input).toEqual({ kind: "low_stock" }),
    )
  })

  it("asks for a range for top customers and sends it", async () => {
    const api = setup()
    const user = userEvent.setup()
    renderApp("/home?embedded=1")
    await user.click(await screen.findByRole("combobox", { name: "Export data" }))
    await user.click(await screen.findByRole("option", { name: "Top customers" }))
    expect(await screen.findByLabelText("Export from day")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Export" }))
    await waitFor(() =>
      expect(api.callsTo("admin.reports.export").at(-1)?.input).toMatchObject({
        kind: "top_customers",
      }),
    )
    const input = api.callsTo("admin.reports.export").at(-1)?.input as {
      from?: string
      to?: string
    }
    expect(input.from).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(input.to).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
