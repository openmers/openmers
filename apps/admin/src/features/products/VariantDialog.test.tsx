import { toast } from "@openmers/ui"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  // Toasts live in a module-level store; a leftover one would satisfy the next test's assertion.
  toast.dismiss()
})

const variant = (overrides: Record<string, unknown> = {}) => ({
  publicId: "var_1",
  sku: "TS-S",
  barcode: null,
  taxCategoryCode: "standard",
  weight: null,
  length: null,
  width: null,
  height: null,
  trackInventory: true,
  allowBackorder: false,
  backorderFloor: null,
  minOrderQty: null,
  orderMultiple: null,
  fulfillmentType: "physical",
  leadTimeDays: null,
  version: 0,
  optionValues: [],
  facetValues: [],
  channels: [],
  ...overrides,
})

const product = (version: number, variants = [variant()]) => ({
  publicId: "prod_1",
  version,
  status: "draft",
  robots: null,
  personalization: null,
  withdrawalExemptKind: null,
  customFields: null,
  metadata: null,
  privateMetadata: null,
  createdAt: 0,
  updatedAt: 0,
  translations: [
    {
      lang: "en",
      name: "T-shirt",
      slug: "tshirt",
      description: null,
      seoTitle: null,
      seoDescription: null,
    },
  ],
  options: [],
  variants,
  facetValues: [],
  channels: [],
})

const WRITE = ["products:read", "products:write"]
const categories = () => ({ items: [{ code: "standard", name: "Standard", rates: [] }] })

async function openEditor(permissions: string[], handlers: Record<string, () => unknown>) {
  const api = mockApi({
    "admin.me": me(permissions),
    "admin.products.get": () => product(1),
    "admin.tax.categories.list": categories,
    ...handlers,
  })
  renderApp("/products/prod_1?embedded=1")
  await screen.findByRole("cell", { name: "TS-S" })
  return { api, user: userEvent.setup() }
}

describe("VariantDialog", () => {
  it("adds a variant with only the fields the API accepts", async () => {
    const { api, user } = await openEditor(WRITE, {
      "admin.products.variants.create": () => ({ ok: true, publicId: "var_2", version: 0 }),
    })

    await user.click(screen.getByRole("button", { name: "Add variant" }))
    const dialog = within(await screen.findByRole("dialog"))
    await user.type(dialog.getByLabelText("SKU"), "TS-M")
    await user.click(dialog.getByRole("combobox", { name: "Tax category" }))
    await user.click(await screen.findByRole("option", { name: "Standard" }))
    await user.click(dialog.getByRole("button", { name: "Add" }))

    expect(await screen.findByText("Variant added")).toBeInTheDocument()
    expect(api.callsTo("admin.products.variants.create")[0]?.input).toMatchObject({
      productPublicId: "prod_1",
      variant: { sku: "TS-M", taxCategoryCode: "standard", fulfillmentType: "physical" },
    })
  })

  it("edits a variant and sends its own version in the patch", async () => {
    const { api, user } = await openEditor(WRITE, {
      "admin.products.variants.update": () => ({ ok: true, publicId: "var_1", version: 1 }),
    })

    await user.click(screen.getByRole("button", { name: "Edit TS-S" }))
    const dialog = within(await screen.findByRole("dialog"))
    const sku = dialog.getByLabelText("SKU")
    await user.clear(sku)
    await user.type(sku, "TS-L")
    await user.click(dialog.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Variant saved")).toBeInTheDocument()
    expect(api.callsTo("admin.products.variants.update")[0]?.input).toMatchObject({
      publicId: "var_1",
      productPublicId: "prod_1",
      version: 0,
      patch: { sku: "TS-L" },
    })
  })

  it("changes a variant's option value", async () => {
    const values = [
      { code: "s", position: 0, name: "Small" },
      { code: "m", position: 1, name: "Medium" },
    ]
    const { api, user } = await openEditor(WRITE, {
      "admin.products.get": () => ({
        ...product(1, [variant({ optionValues: [{ option: "size", value: "s" }] })]),
        options: [{ code: "size", position: 0, name: "Size", values }],
      }),
      "admin.products.variants.update": () => ({ ok: true, publicId: "var_1", version: 1 }),
    })

    await user.click(screen.getByRole("button", { name: "Edit TS-S" }))
    const dialog = within(await screen.findByRole("dialog"))
    await user.click(dialog.getByRole("combobox", { name: "Size" }))
    await user.click(await screen.findByRole("option", { name: "Medium" }))
    await user.click(dialog.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Variant saved")).toBeInTheDocument()
    expect(api.callsTo("admin.products.variants.update")[0]?.input).toMatchObject({
      patch: { optionValues: [{ option: "size", value: "m" }] },
    })
  })

  it("shows a required-field error linked to its input only after submit", async () => {
    const { user } = await openEditor(WRITE, {})
    await user.click(screen.getByRole("button", { name: "Add variant" }))
    const dialog = within(await screen.findByRole("dialog"))
    const sku = dialog.getByLabelText("SKU")
    expect(sku).not.toHaveAttribute("aria-invalid")
    expect(dialog.queryByRole("alert")).not.toBeInTheDocument()

    await user.click(dialog.getByRole("button", { name: "Add" }))

    expect(sku).toHaveAttribute("aria-invalid", "true")
    expect(sku).toHaveAttribute("aria-describedby", "variant-sku-error")
    expect(dialog.getByRole("alert")).toHaveTextContent(/.+/)
  })

  it("shows the server's version conflict sentence", async () => {
    const { user } = await openEditor(WRITE, {
      "admin.products.variants.update": () => {
        throw new ApiFail("CONFLICT", 409, "version conflict: variant changed by another write")
      },
    })

    await user.click(screen.getByRole("button", { name: "Edit TS-S" }))
    const dialog = within(await screen.findByRole("dialog"))
    await user.click(dialog.getByRole("button", { name: "Save" }))

    expect(
      await screen.findByText("version conflict: variant changed by another write"),
    ).toBeInTheDocument()
  })

  it("deletes a variant after confirmation", async () => {
    const { api, user } = await openEditor(WRITE, {
      "admin.products.get": () =>
        product(1, [variant(), variant({ publicId: "var_2", sku: "TS-M" })]),
      "admin.products.variants.remove": () => ({ ok: true, publicId: "var_1" }),
    })

    await user.click(screen.getByRole("button", { name: "Delete TS-S" }))
    const dialog = within(await screen.findByRole("alertdialog"))
    await user.click(dialog.getByRole("button", { name: "Delete" }))

    expect(await screen.findByText("Variant deleted")).toBeInTheDocument()
    expect(api.callsTo("admin.products.variants.remove")[0]?.input).toEqual({
      publicId: "var_1",
      productPublicId: "prod_1",
      version: 0,
    })
  })

  it("shows the server's refusal when deleting the last variant", async () => {
    const { user } = await openEditor(WRITE, {
      "admin.products.variants.remove": () => {
        throw new ApiFail("INVALID_INPUT", 400, "the last variant cannot be deleted")
      },
    })

    await user.click(screen.getByRole("button", { name: "Delete TS-S" }))
    const dialog = within(await screen.findByRole("alertdialog"))
    await user.click(dialog.getByRole("button", { name: "Delete" }))

    expect(await screen.findByText("the last variant cannot be deleted")).toBeInTheDocument()
  })

  it("keeps unsaved product edits when a variant is added", async () => {
    let current = product(1)
    const api = mockApi({
      "admin.me": me(WRITE),
      "admin.products.get": () => current,
      "admin.tax.categories.list": categories,
      "admin.products.variants.create": () => {
        current = product(1, [variant(), variant({ publicId: "var_2", sku: "TS-M" })])
        return { ok: true, publicId: "var_2", version: 0 }
      },
    })
    renderApp("/products/prod_1?embedded=1")
    const user = userEvent.setup()

    const title = await screen.findByLabelText("Title")
    await user.clear(title)
    await user.type(title, "Edited title")
    await user.click(screen.getByRole("button", { name: "Add variant" }))
    const dialog = within(await screen.findByRole("dialog"))
    await user.type(dialog.getByLabelText("SKU"), "TS-M")
    await user.click(dialog.getByRole("button", { name: "Add" }))

    expect(await screen.findByText("Variant added")).toBeInTheDocument()
    await waitFor(() => expect(api.callsTo("admin.products.get").length).toBeGreaterThan(1))
    // The reload must not reseed the form; the typed title survives.
    expect(await screen.findByLabelText("Title")).toHaveValue("Edited title")
  })

  it("hides variant writes without products:write", async () => {
    await openEditor(["products:read"], {})

    expect(screen.queryByRole("button", { name: "Add variant" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Edit TS-S" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Delete TS-S" })).not.toBeInTheDocument()
  })
})
