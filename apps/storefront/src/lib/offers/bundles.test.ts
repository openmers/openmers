import { bundleConfig, upsellConfig } from "@openmers/contract/offers"
import { expect, it, vi } from "vitest"
import type { ShopClient } from "../api"
import type { ProductModel, VariantModel } from "../present"
import { addBundle, bundleLines, extraLines } from "./bundlePost"
import { type BundleOffer, bundlesFor, setPrice, tierModels } from "./bundleView"
import { extrasOf } from "./extras"
import type { OfferOf } from "./loadOffers"
import type { OfferProduct } from "./offerProducts"

const variant = (id: string, price: number, more: Partial<VariantModel> = {}) =>
  ({ id, label: id, price, priceText: "", inStock: true, ...more }) as VariantModel
const product = (id: string, variants: VariantModel[], collections: string[] = []) =>
  ({
    id,
    title: id,
    collections,
    variants,
    images: [],
    price: { currency: "USD" },
  }) as unknown as OfferProduct & ProductModel
const offer = (id: string, config: object) =>
  ({ id, config: bundleConfig.parse({ tiers: [{ quantity: 2 }], ...config }) }) as BundleOffer
const USD = { currency: "USD", shop: "USD" }

it("finds the offers of a product", () => {
  const all = offer("all", { hiddenProducts: ["prd_2"] })
  const set = offer("set", { mode: "set", items: [{ product: "prd_1" }, { product: "prd_2" }] })
  const mix = offer("mix", { mode: "mix", collections: ["col_1"] })
  const of = (id: string, collections: string[] = []) => {
    const { quantity, others } = bundlesFor([all, set, mix], product(id, [], collections))
    return [quantity?.id, ...others.map((one) => one.id)]
  }
  expect(of("prd_1")).toEqual(["all", "set"])
  expect(of("prd_2", ["col_1"])).toEqual([undefined, "set", "mix"])
  expect(of("prd_3")).toEqual(["all"])
})

it("prices the choices, smallest first, with one of them chosen", () => {
  const { tiers } = bundleConfig.parse({
    tiers: [
      { quantity: 3, discount: "price", price: 2500 },
      { quantity: 1 },
      { quantity: 2, discount: "percent", bp: 1000 },
    ],
  })
  const rows = tierModels({ tiers }, variant("var_1", 1000), USD, "en")
  expect(
    rows.map(({ index, priceText, savedPercent }) => [index, priceText, savedPercent]),
  ).toEqual([
    [1, "$10.00", 0],
    [2, "$18.00", 10],
    [0, "$25.00", 17],
  ])
  expect(rows.map(({ selected }) => selected)).toEqual([true, false, false])
  // an amount says nothing in another currency; pairs only leaves one and three out
  expect(tierModels({ tiers }, variant("v", 1), { ...USD, currency: "EUR" }, "en")).toHaveLength(2)
  const pairs = variant("v", 1000, { quantityRule: { min: 2, step: 2 } })
  expect(tierModels({ tiers }, pairs, USD, "en")).toHaveLength(1)
})

it("prices a set only while all of it can be bought", () => {
  const config = bundleConfig.parse({
    mode: "set",
    items: [{ product: "a", quantity: 2 }, { product: "b" }],
    tiers: [{ discount: "amount", amount: 500 }],
  })
  const a = product("a", [variant("a1", 1000)])
  const b = product("b", [variant("b1", 900, { inStock: false }), variant("b2", 1500)])
  expect(setPrice(config, [a, b], "USD", "en")).toMatchObject({
    priceText: "$30.00",
    wasText: "$35.00",
    savedText: "$5.00",
  })
  expect(setPrice(config, [a], "USD", "en")).toBeNull()
})

it("reads the pieces of a form and says when one was not added", async () => {
  const form = (fields: [string, string][]) => {
    const data = new FormData()
    for (const [name, value] of fields) data.append(name, value)
    return data
  }
  const chosen = form([
    ["variant", "v1"],
    ["tier", "1"],
    ["quantity-1", "3"],
  ])
  expect(bundleLines(chosen)).toEqual([{ variant: "v1", quantity: 3 }])
  chosen.append("unit-1", "v1")
  chosen.append("unit-1", "v2")
  chosen.append("unit-1", "v1")
  expect(bundleLines(chosen)).toEqual([
    { variant: "v1", quantity: 2 },
    { variant: "v2", quantity: 1 },
  ])
  const set = form([
    ["unit", "a"],
    ["unit-quantity", "2"],
    ["unit", "b"],
    ["unit-quantity", "1"],
    ["count-c", "0"],
    ["count-d", "4"],
    ["count-e", "-1"],
  ])
  expect(bundleLines(set)).toEqual([
    { variant: "a", quantity: 2 },
    { variant: "b", quantity: 1 },
    { variant: "d", quantity: 4 },
  ])
  const addLines = vi
    .fn()
    .mockResolvedValue({ results: [{ status: "added" }, { status: "rejected" }] })
  const api = { cart: { addLines } } as unknown as ShopClient
  expect(await addBundle(set, api)).toBe(false)
  expect(await addBundle(form([]), api)).toBe(false)
  expect(addLines).toHaveBeenCalledOnce()
})

it("offers extras that can be added at once, at their price beside the product", () => {
  const config = upsellConfig.parse({
    items: [
      { product: "a", discount: "percent", bp: 1000 },
      { product: "b" },
      { product: "c", discount: "amount", amount: 300 },
    ],
  })
  const products = [
    product("a", [variant("a1", 1000), variant("a2", 2000, { inStock: false })]),
    product("b", [variant("b1", 500)]),
    product("c", [variant("c1", 200)]),
  ]
  const upsell = { config } as OfferOf<"upsell">
  const extras = (beside: string, currency = "USD") =>
    extrasOf(upsell, products, beside, currency, "en").map(({ index, variants }) => [
      index,
      ...variants.map(({ price, wasText }) => [price, wasText]),
    ])
  expect(extras("b")).toEqual([
    [0, [900, "$10.00"]],
    [2, [0, "$2.00"]],
  ])
  // the shop's own currency is another one
  expect(extras("a", "EUR")).toEqual([
    [1, [500, undefined]],
    [2, [200, undefined]],
  ])
  const form = new FormData()
  for (const [name, value] of [
    ["extra", "2"],
    ["extra-0", "a1"],
    ["extra-2", "c1"],
  ] as const) {
    form.append(name, value)
  }
  expect(extraLines(form)).toEqual([{ variant: "c1", quantity: 1 }])
})
