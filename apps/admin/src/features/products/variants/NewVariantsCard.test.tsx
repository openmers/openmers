import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../../test/http"
import { renderApp } from "../../../test/renderApp"
import { product, variant } from "../productFixtures"

afterEach(() => vi.unstubAllGlobals())

const LIST = { publicId: "pl_1", currency: "USD", type: "base", isDefault: true, follow: null }

it("creates a product whose variants each have their own price and stock", async () => {
  let created: { variants: { optionValues: { option: string; value: string }[] }[] } | undefined
  const api = mockApi({
    "admin.me": me([
      "products:read",
      "products:write",
      "prices:read",
      "prices:write",
      "stock:read",
      "stock:write",
    ]),
    "admin.products.usedOptions": () => [{ name: "Color", values: ["Blue", "Gray"] }],
    "admin.priceLists.list": () => [LIST],
    "admin.stock.locations.list": () => [
      { publicId: "loc_1", name: "Depot", active: true, channelPriority: 0 },
    ],
    "admin.tax.categories.list": () => ({ items: [{ code: "standard", name: "Standard" }] }),
    "admin.products.create": (input) => {
      created = input as typeof created
      return { ok: true, publicId: "prod_1", version: 0 }
    },
    "admin.products.get": () =>
      product(
        0,
        (created?.variants ?? []).map(({ optionValues }, at) =>
          variant({ publicId: `var_${at}`, sku: `MUG-${at}`, optionValues }),
        ),
      ),
    "admin.prices.set": () => [{ ok: true }],
    "admin.stock.levels.importCsv": () => ({ total: 1, applied: 1, errors: [] }),
  })
  const user = userEvent.setup()
  renderApp("/products/new?embedded=1")
  await user.type((await screen.findAllByLabelText(/^(Name|Title)/))[0] as HTMLElement, "Mug")
  const card = within(screen.getByRole("region", { name: "Variants" }))
  await user.type(await card.findByLabelText(/^Price of/), "10")

  await user.click(card.getByRole("button", { name: "Add option" }))
  await user.click(await card.findByRole("option", { name: "Color" }))
  await user.click(card.getByRole("option", { name: "Blue" }))
  // another spelling of a known value is written as it was
  await user.type(card.getByRole("combobox", { name: "Add value" }), "gray{Enter}Red{Enter}")
  await user.click(card.getByRole("button", { name: "Save option" }))
  expect(card.getByRole("button", { name: "Edit option Color" })).toHaveTextContent("BlueGrayRed")

  const gray = card.getByLabelText("Price of Gray in USD")
  expect(gray).toHaveValue("10")
  await user.clear(gray)
  await user.type(gray, "12")
  await user.type(card.getByLabelText(/^Stock of Gray/), "{selectall}5")
  await user.click(card.getByRole("button", { name: "Red" }))
  await user.click(card.getByRole("button", { name: "Remove Red" }))

  await user.click(screen.getByRole("button", { name: "Create" }))
  await waitFor(() => expect(api.callsTo("admin.stock.levels.importCsv")).toHaveLength(1))
  expect(created).toMatchObject({
    options: [
      {
        code: "color",
        name: "Color",
        values: [{ name: "Blue" }, { name: "Gray" }, { name: "Red" }],
      },
    ],
    variants: [
      { optionValues: [{ option: "color", value: "blue" }] },
      { optionValues: [{ option: "color", value: "gray" }] },
    ],
  })
  expect(api.callsTo("admin.prices.set")[0]?.input).toMatchObject({
    items: [
      { variantPublicId: "var_0", amount: 1000 },
      { variantPublicId: "var_1", amount: 1200 },
    ],
  })
  expect(api.callsTo("admin.stock.levels.importCsv")[0]?.input).toMatchObject({
    csv: 'sku,location,on_hand\n"MUG-1",loc_1,5',
  })
})

it("does not create a product with an option that has no values", async () => {
  const api = mockApi({
    "admin.me": me(["products:read", "products:write"]),
    "admin.products.usedOptions": () => [],
  })
  const user = userEvent.setup()
  renderApp("/products/new?embedded=1")
  await user.type((await screen.findAllByLabelText(/^(Name|Title)/))[0] as HTMLElement, "Mug")
  await user.click(screen.getByRole("button", { name: "Add option" }))
  await user.type(screen.getByRole("combobox", { name: "Search or add option" }), "Scent{Enter}")
  await user.click(screen.getByRole("button", { name: "Create" }))
  expect(await screen.findByRole("alert")).toHaveTextContent("at least one value")
  expect(api.callsTo("admin.products.create")).toHaveLength(0)
})

it("keeps the cursor in the name while it is written, and offers the names again once it is empty", async () => {
  mockApi({
    "admin.me": me(["products:read", "products:write"]),
    "admin.products.usedOptions": () => [{ name: "Color", values: ["Blue"] }],
  })
  const user = userEvent.setup()
  renderApp("/products/new?embedded=1")
  await user.click(await screen.findByRole("button", { name: "Add option" }))
  await user.click(await screen.findByRole("option", { name: "Color" }))
  expect(screen.getByRole("combobox", { name: "Add value" })).toHaveFocus()
  const name = screen.getByLabelText("Option name")
  await user.click(name)
  await user.keyboard("{Backspace}{Backspace}{Backspace}rs")
  expect(name).toHaveFocus()
  expect(name).toHaveValue("Cors")

  await user.keyboard("{Backspace}{Backspace}{Backspace}{Backspace}")
  expect(screen.getByRole("combobox", { name: "Search or add option" })).toHaveFocus()
  await user.keyboard("Scent{Enter}Rose{Enter}")
  // with a value there it stays a plain field, empty or not
  await user.clear(screen.getByLabelText("Option name"))
  await user.keyboard("Smell")
  await user.click(screen.getByRole("button", { name: "Save option" }))
  expect(screen.getByRole("button", { name: "Edit option Smell" })).toHaveTextContent("Rose")
  expect(screen.queryByRole("button", { name: /Edit option Co/ })).not.toBeInTheDocument()
})
