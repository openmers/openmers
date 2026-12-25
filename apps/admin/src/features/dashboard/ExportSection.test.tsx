import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

function stubDownload() {
  Object.assign(URL, { createObjectURL: () => "blob:test", revokeObjectURL: () => {} })
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
}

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
    "admin.reports.export.download": () => ({ ok: true }),
  })
}

describe("ExportSection", () => {
  it("offers low stock without a range and downloads it", async () => {
    stubDownload()
    const api = setup()
    const user = userEvent.setup()
    renderApp("/reports?embedded=1")
    await user.click(await screen.findByRole("combobox", { name: "Export data" }))
    await user.click(await screen.findByRole("option", { name: "Low stock" }))
    expect(screen.queryByLabelText("Export from day")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Export" }))
    await waitFor(() => expect(api.callsTo("admin.reports.export.download")).toHaveLength(1))
    const url = new URL(api.callsTo("admin.reports.export.download")[0]?.url ?? "", "http://x.test")
    expect(url.searchParams.get("kind")).toBe("low_stock")
    expect(await screen.findByText("Export downloaded.")).toBeInTheDocument()
  })

  it("asks for a range for top customers and sends it", async () => {
    stubDownload()
    const api = setup()
    const user = userEvent.setup()
    renderApp("/reports?embedded=1")
    await user.click(await screen.findByRole("combobox", { name: "Export data" }))
    await user.click(await screen.findByRole("option", { name: "Top customers" }))
    expect(await screen.findByLabelText("Export from day")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Export" }))
    await waitFor(() => expect(api.callsTo("admin.reports.export.download")).toHaveLength(1))
    const url = new URL(api.callsTo("admin.reports.export.download")[0]?.url ?? "", "http://x.test")
    expect(url.searchParams.get("kind")).toBe("top_customers")
    expect(url.searchParams.get("from")).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(url.searchParams.get("to")).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
