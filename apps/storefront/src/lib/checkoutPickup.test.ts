import { expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { runCheckoutAction } from "./checkout"

const send = async (fields: Record<string, string>) => {
  const setPickup = vi.fn(async () => ({ cart: null }))
  const form = new FormData()
  for (const [name, value] of Object.entries({ action: "pickup", ...fields })) form.set(name, value)
  const result = await runCheckoutAction(form, { cart: { setPickup } } as unknown as ShopClient, {
    checkoutPath: "/checkout",
    cartPath: "/cart",
    companyPath: "/account/company",
    headers: {},
  })
  return { result, calls: setPickup.mock.calls }
}

const buyer = { method: "shm_1", email: "a@b.co", firstName: "Ada", lastName: "Byron" }

it("sends the place and the name, and goes on to payment", async () => {
  const { result, calls } = await send({ ...buyer, phone: " " })
  expect(calls).toEqual([[buyer]])
  expect(result).toEqual({ kind: "redirect", location: "/checkout#payment" })
})

it("asks again when the name is missing", async () => {
  const { result, calls } = await send({ ...buyer, firstName: " " })
  expect(calls).toEqual([])
  expect(result).toMatchObject({ kind: "error", code: "pickup_failed" })
})
