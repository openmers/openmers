import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { fillFromAccount, rememberFirstAddress } from "./checkoutAccount"
import type { CheckoutModel } from "./checkoutView"

const list = vi.fn()
const create = vi.fn()
const me = vi.fn()
const api = { account: { me, addresses: { list, create } } } as unknown as ShopClient

const blank = { firstName: "", lastName: "", addressLine1: "", city: "", country: "", phone: "" }
const model = (address = {}) =>
  ({
    email: "",
    address: { ...blank, ...address },
    billing: { ...blank },
    hasBillingAddress: false,
  }) as unknown as CheckoutModel
const saved = (id: string, extra = {}) => ({
  id,
  label: null,
  ...blank,
  addressLine1: `Street ${id}`,
  city: "Berlin",
  country: "DE",
  phone: null,
  district: null,
  isDefaultShipping: false,
  isDefaultBilling: false,
  ...extra,
})

beforeEach(() => {
  list.mockReset().mockResolvedValue({ version: 3, items: [] })
  create.mockReset().mockResolvedValue({ id: "adr_1", version: 4 })
  me.mockReset().mockResolvedValue({
    customer: { email: "ada@example.com", firstName: "Ada", lastName: "Lovelace" },
  })
})

describe("fillFromAccount", () => {
  it("leaves a guest's form empty", async () => {
    list.mockRejectedValue(new RpcError("UNAUTHENTICATED"))
    me.mockRejectedValue(new RpcError("UNAUTHENTICATED"))
    const checkout = model()
    expect(await fillFromAccount(api, checkout, null)).toEqual({
      filled: false,
      options: [],
      guest: true,
    })
    expect(checkout.email).toBe("")
  })

  it("starts with the account's e-mail and name when no address is saved", async () => {
    const checkout = model()
    expect((await fillFromAccount(api, checkout, null)).filled).toBe(true)
    expect(checkout.email).toBe("ada@example.com")
    expect(checkout.address).toMatchObject({ firstName: "Ada", lastName: "Lovelace" })
  })

  it("fills the default shipping address and a different default billing address", async () => {
    list.mockResolvedValue({
      version: 1,
      items: [
        saved("a"),
        saved("b", { isDefaultShipping: true }),
        saved("c", { isDefaultBilling: true }),
      ],
    })
    const checkout = model()
    await fillFromAccount(api, checkout, null)
    expect(checkout.address).toMatchObject({ addressLine1: "Street b", phone: "" })
    expect(checkout.billing.addressLine1).toBe("Street c")
    expect(checkout.hasBillingAddress).toBe(true)
  })

  it("keeps the cart's address unless another one is picked", async () => {
    list.mockResolvedValue({ version: 1, items: [saved("a", { isDefaultShipping: true })] })
    const checkout = model({ addressLine1: "On the cart" })
    expect((await fillFromAccount(api, checkout, "unknown")).filled).toBe(false)
    expect(checkout.address.addressLine1).toBe("On the cart")
    expect((await fillFromAccount(api, checkout, "a")).filled).toBe(true)
    expect(checkout.address.addressLine1).toBe("Street a")
  })
})

describe("rememberFirstAddress", () => {
  const form = new FormData()
  for (const [key, value] of Object.entries({
    addressLine1: "Main 1",
    city: "Bonn",
    country: "DE",
  }))
    form.set(key, value)

  it("saves the first address as the default", async () => {
    await rememberFirstAddress(api, form)
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        version: 3,
        address: expect.objectContaining({ addressLine1: "Main 1", company: null }),
        defaultShipping: true,
      }),
    )
  })

  it("adds nothing for a guest or when the book has an address", async () => {
    list.mockResolvedValueOnce({ version: 3, items: [saved("a")] })
    await rememberFirstAddress(api, form)
    list.mockRejectedValueOnce(new RpcError("UNAUTHENTICATED"))
    await rememberFirstAddress(api, form)
    expect(create).not.toHaveBeenCalled()
  })
})
