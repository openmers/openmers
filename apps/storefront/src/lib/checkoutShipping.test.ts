import { expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { runCheckoutAction } from "./checkout"

async function saveAddress(methods: string[]) {
  const shippingOptions = methods.map((id) => ({ id }))
  const setAddress = vi.fn(async () => ({ cart: { shippingOptions, shippingMethod: null } }))
  const setShippingMethod = vi.fn(async () => ({ cart: null }))
  const form = new FormData()
  const address = { addressLine1: "Main 1", city: "Berlin", country: "DE" }
  for (const [name, value] of Object.entries({ action: "address", email: "a@b.co", ...address })) {
    form.set(name, value)
  }
  await runCheckoutAction(
    form,
    { cart: { setAddress, setShippingMethod } } as unknown as ShopClient,
    { checkoutPath: "/checkout", cartPath: "/cart", companyPath: "/account/company", headers: {} },
  )
  return setShippingMethod.mock.calls
}

it("takes the only shipping method and leaves a real choice to the shopper", async () => {
  expect(await saveAddress(["shm_1"])).toEqual([[{ method: "shm_1" }]])
  expect(await saveAddress(["shm_1", "shm_2"])).toEqual([])
})
