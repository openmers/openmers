import { RpcError } from "@openmers/contract/client"
import { parseAddressForm } from "./accountAddresses"
import type { ShopClient } from "./api"
import type { CheckoutAddressModel, CheckoutModel } from "./checkoutView"

// What a signed-in shopper's account brings to the checkout. A guest gets an UNAUTHENTICATED answer, and
// no failure here may stop the checkout: the form is then simply empty.

type SavedAddress = Awaited<ReturnType<ShopClient["account"]["addresses"]["list"]>>["items"][number]

export type SavedAddressOption = { id: string; text: string }
export type AccountFill = { filled: boolean; options: SavedAddressOption[]; guest?: boolean }

function toModel(saved: SavedAddress, empty: CheckoutAddressModel): CheckoutAddressModel {
  const keys = Object.keys(empty) as (keyof CheckoutAddressModel)[]
  return Object.fromEntries(keys.map((key) => [key, saved[key] ?? ""])) as CheckoutAddressModel
}

function optionText(saved: SavedAddress): string {
  return saved.label || [saved.addressLine1, saved.district, saved.city].filter(Boolean).join(", ")
}

/**
 * Fills the address form of a signed-in shopper: the address they picked (`wanted`), else, while the cart
 * has none, their default one, e-mail and name. Returns the address book to pick from.
 */
export async function fillFromAccount(
  api: ShopClient,
  checkout: CheckoutModel,
  wanted: string | null,
): Promise<AccountFill> {
  try {
    const [{ items }, { customer }] = await Promise.all([
      api.account.addresses.list(),
      api.account.me(),
    ])
    const options = items.map((item) => ({ id: item.id, text: optionText(item) }))
    const picked = items.find((item) => item.id === wanted)
    const fresh = !checkout.address.addressLine1
    const billing = items.find((item) => item.isDefaultBilling)
    // the billing address is asked last, when the cart has the other one already
    if (!picked && !fresh) {
      const { addressLine1, city } = checkout.address
      const same = billing?.addressLine1 === addressLine1 && billing.city === city
      if (billing && !same && !checkout.hasBillingAddress) {
        checkout.billing = toModel(billing, checkout.billing)
        checkout.hasBillingAddress = true
      }
      return { filled: false, options }
    }
    const shipping = picked ?? items.find((item) => item.isDefaultShipping)
    checkout.email ||= customer.email
    if (shipping) {
      checkout.address = toModel(shipping, checkout.address)
    } else {
      checkout.address.firstName ||= customer.firstName ?? ""
      checkout.address.lastName ||= customer.lastName ?? ""
    }
    if (fresh && billing && billing.id !== shipping?.id && !checkout.hasBillingAddress) {
      checkout.billing = toModel(billing, checkout.billing)
      checkout.hasBillingAddress = true
    }
    return { filled: true, options }
  } catch (error) {
    const guest = error instanceof RpcError && error.code === "UNAUTHENTICATED"
    return { filled: false, options: [], guest }
  }
}

/** Keeps the first address a signed-in shopper checks out with, so the next order starts filled in. */
export async function rememberFirstAddress(api: ShopClient, formData: FormData): Promise<void> {
  const parsed = parseAddressForm(formData)
  if (!parsed.ok) return
  try {
    const { items, version } = await api.account.addresses.list()
    if (items.length > 0) return
    await api.account.addresses.create({
      version,
      address: parsed.address,
      defaultShipping: true,
      defaultBilling: true,
    })
  } catch {
    // a guest, or a refused save: the cart already has the address
  }
}
