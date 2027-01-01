import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { buildVariantUpdate, emptyVariant } from "./variantFormState"

afterEach(() => vi.unstubAllGlobals())

it("creates a product with a brand, type and tags", async () => {
  const api = mockApi({
    "admin.me": me(["products:read", "products:write"]),
    "admin.products.labels": () => ({ vendors: ["Acme"], types: [], tags: ["gift"] }),
    "admin.products.create": () => ({ ok: true, publicId: "prod_1", version: 0 }),
  })
  renderApp("/products/new?embedded=1")
  const user = userEvent.setup()
  await user.click(await screen.findByRole("button", { name: /^Brand/ }))
  await user.type(screen.getByRole("textbox", { name: "Brand" }), "ac")
  await user.click(screen.getByRole("button", { name: "Acme" }))
  await user.keyboard("{Escape}")
  await user.click(screen.getByRole("button", { name: /^Product type/ }))
  await user.type(screen.getByRole("textbox", { name: "Product type" }), "Mug{Enter}")
  await user.click(screen.getByRole("button", { name: "Add tag" }))
  await user.type(screen.getByRole("textbox", { name: "Add tag" }), "gift, new{Enter}")
  await user.type(screen.getByRole("textbox", { name: "Add tag" }), "old")
  await user.click(screen.getByRole("button", { name: "Add" }))
  await user.keyboard("{Escape}")
  await user.click(screen.getByRole("button", { name: "Remove tag old" }))
  await user.type(screen.getAllByLabelText(/^(Name|Title)/)[0] as HTMLElement, "Mug")
  await user.click(screen.getByRole("button", { name: "Create" }))
  await waitFor(() => expect(api.callsTo("admin.products.create")).toHaveLength(1))
  expect(api.callsTo("admin.products.create")[0]?.input).toMatchObject({
    vendor: "Acme",
    productType: "Mug",
    googleCategory: null,
    tags: ["gift", "new"],
  })
})

it("sends the cost only when it was typed and reads the unit measure", () => {
  const values = { ...emptyVariant, sku: "A", taxCategoryCode: "standard", cost: "450" }
  const patch = (over: Partial<typeof values>) => buildVariantUpdate({ ...values, ...over }, [], [])
  expect(patch({}).patch).not.toHaveProperty("cost")
  const measure = { ...emptyVariant.measure, quantity: "0,75", unit: "l" as const }
  expect(patch({ costTouched: true, measure })).toMatchObject({
    patch: {
      cost: 450,
      unitMeasure: { quantity: 0.75, unit: "l", perQuantity: 1, perUnit: "l" },
    },
    errors: {},
  })
  expect(patch({ measure: { ...measure, quantity: "x" } }).errors.measure).toBeTruthy()
  expect(patch({ hsCode: "abc" }).errors.hsCode).toMatch("digits")
})
