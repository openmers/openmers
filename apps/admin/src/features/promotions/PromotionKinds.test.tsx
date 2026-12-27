import { toast } from "@openmers/ui"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

const saved = {
  publicId: "prm_1",
  name: "Socks",
  version: 0,
  startsAt: null,
  endsAt: null,
  enabled: true,
  priority: 0,
  couponCode: null,
  uniqueCodes: false,
  usageLimit: null,
  perCustomerLimit: null,
  used: 4,
  conditions: [],
  actions: [{ code: "linePercent", args: { bp: 1000 } }],
  stackable: true,
  combinesWith: null,
  applyToContract: false,
  tags: [],
  channelIds: [],
  createdAt: 0,
  updatedAt: 0,
}

function open(path: string) {
  const api = mockApi({
    "admin.promotions.codes": () => ({ items: [], total: 0, used: 0, nextCursor: null }),
    "admin.me": me(["promotions:read", "promotions:write", "products:read"]),
    "admin.products.list": () => ({
      items: [
        { publicId: "prd_shirt", name: "Shirt" },
        { publicId: "prd_socks", name: "Socks" },
      ],
      nextCursor: null,
    }),
    "admin.promotions.create": () => ({ ok: true, publicId: "prm_1", version: 0 }),
    "admin.promotions.update": () => ({ ok: true, publicId: "prm_1", version: 1 }),
    "admin.promotions.get": () => saved,
  })
  renderApp(path)
  return { api, user: userEvent.setup() }
}

it("picks buy X get Y and saves it as one rule", async () => {
  const { api, user } = open("/promotions/new?embedded=1")
  await user.click(await screen.findByRole("link", { name: /Buy X get Y/ }))
  await user.type(await screen.findByLabelText("Name"), "Socks")
  await user.click(screen.getByRole("button", { name: "Generate a random code" }))
  await user.type(screen.getByLabelText("Quantity to buy"), "2")
  await user.type(screen.getByLabelText("Quantity they get"), "1")
  await user.click(screen.getByRole("button", { name: "Create" }))
  expect(await screen.findByText("Choose the products the customer has to buy.")).toBeVisible()

  await user.type(screen.getByLabelText("Products to buy"), "s")
  await user.click(await screen.findByRole("option", { name: "Shirt" }))
  await user.type(screen.getByLabelText("Products they get"), "s")
  await user.click(await screen.findByRole("option", { name: "Socks" }))
  await user.click(screen.getByRole("combobox", { name: "At this price" }))
  await user.click(await screen.findByRole("option", { name: "Free" }))
  expect(screen.getByText("When they buy 2, they get 1 free")).toBeVisible()
  await user.click(screen.getByRole("checkbox", { name: "Shipping discounts" }))
  await user.click(screen.getByRole("button", { name: "Create" }))

  await waitFor(() => expect(api.callsTo("admin.promotions.create")).toHaveLength(1))
  expect(api.callsTo("admin.promotions.create")[0]?.input).toMatchObject({
    couponCode: expect.stringMatching(/^[A-Z2-9]{12}$/),
    combinesWith: ["shipping"],
    conditions: [],
    actions: [
      {
        code: "buyXGetY",
        args: {
          buyQuantity: 2,
          buyProductIds: ["prd_shirt"],
          getQuantity: 1,
          getProductIds: ["prd_socks"],
          bp: 10_000,
        },
      },
    ],
  })
})

it("opens a stored order discount in its form and keeps the old combination switch", async () => {
  const { api, user } = open("/promotions/prm_1?embedded=1")
  expect(await screen.findByText("Discount value")).toBeVisible()
  expect(screen.getByText("Used 4 times")).toBeVisible()
  expect(screen.getByRole("checkbox", { name: "Order discounts" })).toBeChecked()
  await user.click(screen.getByRole("combobox", { name: "Type" }))
  await user.click(await screen.findByRole("option", { name: "Fixed amount" }))
  await user.type(screen.getByLabelText(/^Amount/), "500")
  await user.click(screen.getByRole("combobox", { name: "Minimum purchase" }))
  await user.click(await screen.findByRole("option", { name: "Minimum number of items" }))
  await user.type(screen.getByLabelText("Minimum quantity"), "3")
  await user.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(api.callsTo("admin.promotions.update")).toHaveLength(1))
  expect(api.callsTo("admin.promotions.update")[0]?.input).toMatchObject({
    patch: {
      combinesWith: null,
      stackable: true,
      conditions: [{ code: "containsProducts", args: { minQuantity: 3 } }],
      actions: [{ code: "orderAmount", args: { amount: 500 } }],
    },
  })
})

it("limits free shipping to a country found by name", async () => {
  const { api, user } = open("/promotions/new?embedded=1&kind=shipping")
  await user.click(await screen.findByRole("radio", { name: /Automatic/ }))
  await user.type(screen.getByLabelText("Name"), "Free to Germany")
  await user.type(screen.getByLabelText("Countries"), "german")
  await user.click(await screen.findByRole("option", { name: "Germany" }))
  await user.click(screen.getByRole("button", { name: "Create" }))
  await waitFor(() => expect(api.callsTo("admin.promotions.create")).toHaveLength(1))
  expect(api.callsTo("admin.promotions.create")[0]?.input).toMatchObject({
    conditions: [{ code: "shipsTo", args: { countries: ["DE"] } }],
    actions: [{ code: "shippingPercent", args: { bp: 10_000 } }],
  })
})

it("takes an amount off the chosen products once, from a minimum of them", async () => {
  const { api, user } = open("/promotions/new?embedded=1&kind=products")
  await user.type(await screen.findByLabelText("Coupon code"), "SHIRT5")
  await user.click(screen.getByRole("combobox", { name: "Type" }))
  await user.click(await screen.findByRole("option", { name: "Fixed amount" }))
  await user.type(screen.getByLabelText(/^Amount/), "5")
  await user.click(screen.getByRole("checkbox", { name: "Only once per order" }))
  await user.type(screen.getByLabelText("Products"), "s")
  await user.click(await screen.findByRole("option", { name: "Shirt" }))
  await user.click(screen.getByRole("combobox", { name: "Minimum purchase" }))
  await user.click(await screen.findByRole("option", { name: "Minimum number of items" }))
  await user.type(screen.getByLabelText("Minimum quantity"), "2")
  expect(screen.getByRole("combobox", { name: "What counts" })).toHaveTextContent(/^Only/)
  await user.type(screen.getByLabelText("Tags"), "summer{Enter}")
  await user.click(screen.getByRole("button", { name: "Create" }))
  await waitFor(() => expect(api.callsTo("admin.promotions.create")).toHaveLength(1))
  expect(api.callsTo("admin.promotions.create")[0]?.input).toMatchObject({
    name: "SHIRT5",
    couponCode: "SHIRT5",
    tags: ["summer"],
    conditions: [{ code: "containsProducts", args: { productIds: ["prd_shirt"], minQuantity: 2 } }],
    actions: [{ code: "lineAmount", args: { productIds: ["prd_shirt"], oncePerOrder: true } }],
  })
})
