import { toast } from "@openmers/ui"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../../test/http"
import { renderApp } from "../../../test/renderApp"
import { product, variant } from "../productFixtures"

afterEach(() => {
  vi.unstubAllGlobals()
  // Toasts live in a module-level store; a leftover one would satisfy the next test's assertion.
  toast.dismiss()
})

const VARIANT = "/products/prod_1/variants/var_1?embedded=1"
const WRITE = ["products:read", "products:write"]
const categories = () => ({ items: [{ code: "standard", name: "Standard", rates: [] }] })

async function openEditor(
  permissions: string[],
  handlers: Record<string, () => unknown>,
  page = "/products/prod_1?embedded=1",
) {
  const api = mockApi({
    "admin.me": me(permissions),
    "admin.products.get": () => product(1),
    "admin.products.update": () => ({ ok: true, publicId: "prod_1", version: 2 }),
    "admin.tax.categories.list": categories,
    ...handlers,
  })
  renderApp(page)
  if (page !== VARIANT) await screen.findByRole("heading", { name: "TS-S" })
  return { api, user: userEvent.setup() }
}

describe("a variant on its product", () => {
  it("adds a variant beside the list, with a new value of its option", async () => {
    const values = [
      { code: "s", position: 0, name: "Small" },
      { code: "m", position: 1, name: "Medium" },
    ]
    const { api, user } = await openEditor(
      WRITE,
      {
        "admin.products.get": () => ({
          ...product(1, [variant({ optionValues: [{ option: "size", value: "s" }] })]),
          options: [{ code: "size", position: 0, name: "Size", values }],
        }),
        "admin.products.setOptions": () => ({
          ok: true,
          publicId: "prod_1",
          version: 2,
          created: 0,
        }),
        "admin.products.variants.create": () => ({ ok: true, publicId: "var_2", version: 0 }),
      },
      VARIANT,
    )

    await user.click(await screen.findByRole("button", { name: "Add variant" }))
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled()
    // asked at once, and what is there already cannot be chosen again
    const search = await screen.findByRole("combobox", { name: "Search or add: Size" })
    expect(screen.getByRole("option", { name: /^Small/ })).toBeDisabled()
    await user.type(search, "Large{Enter}")
    await user.click(screen.getByRole("button", { name: /^SKU/ }))
    await user.type(screen.getByRole("textbox", { name: "SKU" }), "TS-L{Enter}")
    await user.click(screen.getByRole("button", { name: "Add" }))

    await waitFor(() => expect(api.callsTo("admin.products.variants.create")).toHaveLength(1))
    expect(api.callsTo("admin.products.setOptions")[0]?.input).toMatchObject({
      createMissing: false,
      options: [
        { code: "size", values: [{ code: "s" }, { code: "m" }, { code: "large", name: "Large" }] },
      ],
    })
    expect(api.callsTo("admin.products.variants.create")[0]?.input).toMatchObject({
      productPublicId: "prod_1",
      variant: { sku: "TS-L", optionValues: [{ option: "size", value: "large" }] },
    })
    await waitFor(() => expect(screen.queryByText("New variant")).not.toBeInTheDocument())
  })

  it("edits a variant and sends its own version in the patch", async () => {
    const { api, user } = await openEditor(
      WRITE,
      {
        "admin.products.variants.update": () => ({ ok: true, publicId: "var_1", version: 1 }),
      },
      VARIANT,
    )

    await user.click(await screen.findByRole("button", { name: /^SKU/ }))
    const sku = await screen.findByRole("textbox", { name: "SKU" })
    await user.clear(sku)
    await user.type(sku, "TS-L{Enter}")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Product saved")).toBeInTheDocument()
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
    const { api, user } = await openEditor(
      WRITE,
      {
        "admin.products.get": () => ({
          ...product(1, [variant({ optionValues: [{ option: "size", value: "s" }] })]),
          options: [{ code: "size", position: 0, name: "Size", values }],
        }),
        "admin.products.variants.update": () => ({ ok: true, publicId: "var_1", version: 1 }),
      },
      VARIANT,
    )

    await user.click(await screen.findByRole("combobox", { name: "Size" }))
    await user.click(await screen.findByRole("option", { name: "Medium" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Product saved")).toBeInTheDocument()
    expect(api.callsTo("admin.products.variants.update")[0]?.input).toMatchObject({
      patch: { optionValues: [{ option: "size", value: "m" }] },
    })
  })

  it("shows the server's version conflict sentence", async () => {
    const { user } = await openEditor(
      WRITE,
      {
        "admin.products.variants.update": () => {
          throw new ApiFail("CONFLICT", 409, "version conflict: variant changed by another write")
        },
      },
      VARIANT,
    )

    await user.click(await screen.findByRole("switch", { name: "Allow backorder" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(
      await screen.findByText("version conflict: variant changed by another write"),
    ).toBeInTheDocument()
  })

  it("deletes a variant after confirmation", async () => {
    const { api, user } = await openEditor(
      WRITE,
      {
        "admin.products.get": () =>
          product(1, [variant(), variant({ publicId: "var_2", sku: "TS-M" })]),
        "admin.products.variants.remove": () => ({ ok: true, publicId: "var_1" }),
      },
      VARIANT,
    )

    await user.click(await screen.findByRole("button", { name: "More actions for TS-S" }))
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }))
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
    const { user } = await openEditor(
      WRITE,
      {
        "admin.products.variants.remove": () => {
          throw new ApiFail("INVALID_INPUT", 400, "the last variant cannot be deleted")
        },
      },
      VARIANT,
    )

    await user.click(await screen.findByRole("button", { name: "More actions for TS-S" }))
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }))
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
    await user.click(screen.getByRole("button", { name: "Add" }))
    await waitFor(() => expect(api.callsTo("admin.products.get").length).toBeGreaterThan(1))
    // The reload must not reseed the form; the typed title survives.
    expect(await screen.findByLabelText("Title")).toHaveValue("Edited title")
  })

  it("hides variant writes without products:write", async () => {
    await openEditor(["products:read"], {}, VARIANT)

    expect(await screen.findByRole("button", { name: /^SKU/ })).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()

    expect(screen.queryByRole("button", { name: "Add variant" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "More actions for TS-S" })).not.toBeInTheDocument()
  })
})
