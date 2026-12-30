import type { CheckoutFields } from "@openmers/contract"
import { type CartData, type CartModel, toCartModel } from "./cartView"
import type { SavedAddressOption } from "./checkoutAccount"
import type { CheckoutAppField, KeptOrderForm } from "./checkoutAppFields"
import type { InstructionsModel } from "./checkoutInstructions"
import { type CheckoutShippingModel, shippingView } from "./checkoutShippingView"
import type { CheckoutTipModel } from "./checkoutTip"
import { formatPrice } from "./present"
import { cartEvent, type ShopEvent } from "./shopEvents"

export type CheckoutAddressModel = {
  firstName: string
  lastName: string
  company: string
  addressLine1: string
  addressLine2: string
  city: string
  region: string
  district: string
  postalCode: string
  country: string
  phone: string
  taxId: string
  taxIdType: string
}

export type { CheckoutShippingModel }
export type CheckoutPickupModel = {
  method: string
  name: string
  address: string
  note: string | null
  amountText: string
  chosen: boolean
}
/** `feeText`: what choosing it adds to the total; `null` for nothing. */
export type CheckoutPaymentModel = {
  code: string
  name: string
  feeText: string | null
  /** Paid on the provider's own page. */
  online: boolean
}

export type CheckoutCompanyModel = {
  id: string
  name: string
  disabled: boolean
  reason: string | null
  selected: boolean
}

export type CheckoutStoreCreditModel = { available: number; availableText: string }

export const DEFAULT_CHECKOUT_FIELDS: CheckoutFields = {
  company: "optional",
  addressLine2: "optional",
  phone: "optional",
  district: "optional",
  state: "optional",
  postalCode: "optional",
  taxId: "optional",
}

export type CheckoutModel = {
  summary: CartModel
  currency: string
  /** Present only for a signed-in customer with a positive balance in the cart currency. */
  storeCredit: CheckoutStoreCreditModel | null
  email: string
  address: CheckoutAddressModel
  /** Empty values when the billing address is the same as the shipping address. */
  billing: CheckoutAddressModel
  hasBillingAddress: boolean
  shippingOptions: CheckoutShippingModel[]
  /** Places where the order can be collected with only a name. */
  pickup: CheckoutPickupModel[]
  /** Countries the address form offers; `null` offers all. */
  deliveryCountries: string[] | null
  paymentMethods: CheckoutPaymentModel[]
  /** Shown only when the signed-in customer has two or more company memberships. */
  companyOptions: CheckoutCompanyModel[]
  version: number
  /** `false` for a cart of files or gift cards only. */
  needsShipping: boolean
  fields: CheckoutFields
  event: ShopEvent
}

export type CheckoutProps = {
  lang: string
  defaultLang: string
  canonicalPath: string
  title: string
  description: string
  checkoutPath: string
  cartPath: string
  idempotencyKey: string
  errorMessage: string | null
  fieldErrors: Record<string, string>
  edit: string | null
  /** Address book of a signed-in shopper; empty for a guest. */
  savedAddresses: SavedAddressOption[]
  /** Sign-in page leading back here; `null` for a signed-in shopper. */
  signInPath: string | null
  checkout: CheckoutModel | null
  state: "form" | "pending"
  instructions: InstructionsModel | null
  emailed: boolean
  /** Fields the shop's own apps add to the order form. */
  appFields: CheckoutAppField[]
  /** What the buyer answered so far, by field id. */
  appAnswers: Record<string, string>
  /** `needed`: the form asks an approver of the company instead of placing the order. */
  approval: "none" | "needed" | "approved"
  /** Set when the order needs one more answer: what the buyer had filled in. */
  kept: KeptOrderForm | null
  /** Set while the order waits for the code from the SMS. */
  phoneCode: { sent: boolean } | null
  /** Id of the app field that stopped the order. */
  refusedField: string | null
  /** The tip form; `null` where the shop takes none. */
  tip: CheckoutTipModel | null
  /** The signed-in shopper's consent; `null` for a guest. */
  marketingEmail: boolean | null
  /** The shop writes on WhatsApp and this signed-in customer has not agreed to it. */
  asksWhatsapp: boolean
  /** The shop can send order messages on Telegram. */
  offersTelegram: boolean
  /** Ticked beside the e-mail address in the first step; sent along with the order. */
  wantsNews: boolean
  /** The cart holds a billing address of its own. */
  billingSaved: boolean
}

const ADDRESS_KEYS = [
  "firstName",
  "lastName",
  "company",
  "addressLine1",
  "addressLine2",
  "city",
  "region",
  "district",
  "postalCode",
  "country",
  "phone",
  "taxId",
  "taxIdType",
] as const

function text(record: Record<string, unknown> | null, key: string): string {
  const value = record?.[key]
  return typeof value === "string" ? value : ""
}

/** Stored address JSON → every field as text, blank when missing. */
export function toAddressModel(record: Record<string, unknown> | null): CheckoutAddressModel {
  return Object.fromEntries(
    ADDRESS_KEYS.map((key) => [key, text(record, key)]),
  ) as CheckoutAddressModel
}

const ORDER_ROLES = new Set(["admin", "buyer"])

type CompanyMembership = { id: string; name: string; status: string; role: string }

/** Company radios; `wanted` (an order-able id) is preselected, otherwise the first order-able one. */
export function companyOptions(
  companies: readonly CompanyMembership[],
  wanted: string | null = null,
): CheckoutCompanyModel[] {
  if (companies.length < 2) return []
  const options = companies.map((company) => {
    const disabled = company.status !== "approved" || !ORDER_ROLES.has(company.role)
    const reason =
      company.status === "pending"
        ? "Pending approval"
        : company.status !== "approved"
          ? "Suspended"
          : !ORDER_ROLES.has(company.role)
            ? "Your role cannot place orders"
            : null
    return { id: company.id, name: company.name, disabled, reason, selected: false }
  })
  const allowed = options.filter((option) => !option.disabled)
  const chosen = allowed.find((option) => option.id === wanted) ?? allowed[0]
  if (chosen) chosen.selected = true
  return options
}

/** `shop.cart.get` data → checkout form model; `null` when the cart has no lines. */
export function toCheckoutModel(
  data: CartData | null,
  lang: string,
  companies: readonly CompanyMembership[] = [],
  storeCredit: { balance: number; currency: string } | null = null,
  fields: CheckoutFields = DEFAULT_CHECKOUT_FIELDS,
  company: string | null = null,
): CheckoutModel | null {
  if (!data || data.lines.length === 0) return null
  const summary = toCartModel(data, lang)
  if (!summary) return null
  const address = toAddressModel(data.shippingAddress)
  const billing = toAddressModel(data.billingAddress)
  const pickup = (data.pickup ?? []).map(({ amount, ...place }) => ({
    ...place,
    amountText: formatPrice(amount, data.currency, lang),
  }))
  const collected = pickup.some((place) => place.chosen)
  return {
    summary,
    currency: data.currency,
    storeCredit:
      storeCredit && storeCredit.balance > 0
        ? {
            available: storeCredit.balance,
            availableText: formatPrice(storeCredit.balance, storeCredit.currency, lang),
          }
        : null,
    email: data.email ?? "",
    address,
    billing,
    hasBillingAddress: data.billingAddress !== null,
    pickup,
    // the address on the cart is the place's, so nothing can be sent there
    shippingOptions: (collected
      ? data.shippingOptions.filter((option) => option.id === data.shippingMethod)
      : data.shippingOptions
    ).map((option) => shippingView(option, data, lang)),
    deliveryCountries: data.deliveryCountries,
    paymentMethods: data.paymentMethods.map((method) => ({
      code: method.code,
      name: method.name,
      feeText: method.fee > 0 ? formatPrice(method.fee, data.currency, lang) : null,
      online: method.online === true,
    })),
    companyOptions: companyOptions(companies, company),
    version: data.version,
    needsShipping: data.needsShipping !== false,
    event: cartEvent(data, "checkout_started"),
    fields,
  }
}
