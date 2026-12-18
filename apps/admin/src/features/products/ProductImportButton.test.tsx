import { fireEvent, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const previewResult = {
  dryRun: true,
  total: 2,
  counts: { created: 2, updated: 0, unchanged: 0, failed: 0 },
  rows: [
    { line: 2, ok: true, status: "created", publicId: null, version: null, sku: "CSV-1" },
    { line: 3, ok: true, status: "created", publicId: null, version: null, sku: "CSV-2" },
  ],
  unknownTaxCategories: [{ line: 3, code: "no-such-tax" }],
}

describe("ProductImportButton", () => {
  it("shows unknown tax category rows in the preview before import", async () => {
    const api = mockApi({
      "admin.me": me(["products:read", "products:write"]),
      "admin.products.list": () => ({ items: [], nextCursor: null }),
      "admin.products.importCsv": () => previewResult,
    })
    const user = userEvent.setup()
    renderApp("/products?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Import CSV" }))
    const dialog = within(await screen.findByRole("dialog"))
    fireEvent.change(dialog.getByLabelText("CSV text"), {
      target: { value: "sku,name,taxCategoryCode\nCSV-1,One,standard\nCSV-2,Two,no-such-tax" },
    })
    await user.click(dialog.getByRole("button", { name: "Preview" }))

    expect(
      await dialog.findByText('Line 3: unknown tax category code "no-such-tax"'),
    ).toBeInTheDocument()
    expect(api.callsTo("admin.products.importCsv")[0]?.input).toMatchObject({ dryRun: true })
  })
})
