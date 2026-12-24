import { afterEach, expect, it } from "vitest"
import { commerceHarness } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

it("shows what a line's price was reduced from and still charges the lower one", async () => {
  const h = await commerceHarness(closers)
  const c = h.client()
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 2 })
  const line = async () => {
    const { cart } = (await c.call("shop/cart/get", {})).json
    return { ...cart.lines[0], subtotal: cart.totals.subtotal }
  }
  expect(await line()).toMatchObject({ unitPrice: 1000, unitPriceBefore: null })
  h.run("UPDATE prices SET compare_at_amount = 1500")
  expect(await line()).toMatchObject({ unitPrice: 1000, unitPriceBefore: 1500, subtotal: 2000 })
  h.run("UPDATE prices SET compare_at_amount = 900")
  expect(await line()).toMatchObject({ unitPriceBefore: null })
})
