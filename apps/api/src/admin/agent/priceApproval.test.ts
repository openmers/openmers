import { afterEach, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import { closeAll, harness, type Json, settle } from "./__testing__/harness"

afterEach(closeAll)

it("shows a waiting price change by product name, with the price now and the currency", async () => {
  const args = { priceListPublicId: "", items: [] as Json[] }
  const call: [string, string] = ["prices_set", ""]
  const { provider } = fakeProvider([{ text: "", calls: [call] }])
  const h = await harness({ provider, effort: "high" })
  const { body: product } = await h.call("products/create", {
    translations: [{ lang: "en", name: "Mug", slug: "mug" }],
    variants: [{ sku: "MUG", taxCategoryCode: "standard" }],
  })
  const { body: list } = await h.call("priceLists/create", {
    name: "Main",
    currency: "USD",
    type: "base",
    includesTax: true,
  })
  const { body: detail } = await h.call("products/get", { publicId: product.publicId })
  const variantPublicId = detail.variants[0].publicId
  args.priceListPublicId = list.publicId
  args.items = [{ variantPublicId, amount: 2500 }]
  expect((await h.call("prices/set", args)).status).toBe(200)

  args.items = [
    { variantPublicId, amount: 3000 },
    { variantPublicId, amount: 2800, minQty: 5 },
  ]
  call[1] = JSON.stringify(args)
  const { body: session } = await h.call("agent/sessions/create", {})
  await h.call("agent/send", { sessionId: session.id, text: "30 dollars" })
  const view = await settle(h.call, session.id)
  expect(view.toolCalls[0]).toMatchObject({
    status: "pending_approval",
    subject: "Main",
    currency: "USD",
    prices: [
      { name: "Mug", minQty: 1, before: 2500, amount: 3000 },
      { name: "Mug", minQty: 5, before: null, amount: 2800 },
    ],
  })
})
