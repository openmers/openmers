import type { CheckoutFields } from "@openmers/contract"
import { type CartData, type CartModel, toCartModel } from "./cartView"
import type { CheckoutErrorCode } from "./checkout"
import type { SavedAddressOption } from "./checkoutAccount"
import type { CheckoutAppField, KeptOrderForm } from "./checkoutAppFields"
import type { InstructionsModel } from "./checkoutInstructions"
import { formatPrice } from "./present"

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

export type CheckoutShippingModel = {
  id: string
  name: string
  amountText: string
  selected: boolean
}
/** `feeText`: what choosing it adds to the total; `null` for nothing. */
export type CheckoutPaymentModel = { code: string; name: string; feeText: string | null }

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
  /** Countries the address form offers; `null` offers all. */
  deliveryCountries: string[] | null
  paymentMethods: CheckoutPaymentModel[]
  /** Shown only when the signed-in customer has two or more company memberships. */
  companyOptions: CheckoutCompanyModel[]
  version: number
  fields: CheckoutFields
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
  /** Set when the order needs one more answer: what the buyer had filled in. */
  kept: KeptOrderForm | null
  /** Set while the order waits for the code from the SMS. */
  phoneCode: { sent: boolean } | null
  /** Id of the app field that stopped the order. */
  refusedField: string | null
  /** The signed-in shopper's consent; `null` for a guest. */
  marketingEmail: boolean | null
}

export type CheckoutReturnStatus = "pending" | "failed" | "not_found"

export type CheckoutReturnProps = {
  lang: string
  defaultLang: string
  canonicalPath: string
  title: string
  description: string
  status: CheckoutReturnStatus
  reservation: string
  returnPath: string
  checkoutPath: string
  cartPath: string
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
    shippingOptions: data.shippingOptions.map((option) => ({
      id: option.id,
      name: option.name,
      amountText: formatPrice(option.amount, data.currency, lang),
      selected: option.id === data.shippingMethod,
    })),
    deliveryCountries: data.deliveryCountries,
    paymentMethods: data.paymentMethods.map((method) => ({
      code: method.code,
      name: method.name,
      feeText: method.fee > 0 ? formatPrice(method.fee, data.currency, lang) : null,
    })),
    companyOptions: companyOptions(companies, company),
    version: data.version,
    fields,
  }
}

/** Known checkout failures; unknown codes fall back to a generic line (query text is never echoed). */
const CHECKOUT_ERROR_MESSAGES: Record<CheckoutErrorCode, string> = {
  cart_empty: "Your cart is empty. Add an item before checking out.",
  cart_changed: "Your cart changed. Please review it and try again.",
  email_required: "Enter your email address.",
  email_invalid: "Enter a valid email address.",
  address_invalid: "Check the address fields and try again.",
  billing_invalid: "Check the billing address fields and try again.",
  shipping_failed: "Choose one of the available shipping methods.",
  payment_failed: "That payment method is not available right now.",
  terms_required: "Accept the terms to place your order.",
  company_required: "Choose the company to place this order for.",
  company_blocked:
    "Your company account can't place orders right now. Ask your company admin to check its status and your role.",
  phone_code_sent: "We sent a code to your phone. Type it below to place your order.",
  phone_code_wrong: "That code is not right. Check the message and try again.",
  phone_code_limit: "Too many tries. Choose another payment method, or try again tomorrow.",
  app_refused: "Something is missing in your order. Check the marked fields and try again.",
  checkout_failed: "Your order could not be placed. Please try again.",
}

export function checkoutErrorMessage(code: string | null): string | null {
  if (!code) return null
  // Own keys only: the code comes from the query string.
  if (Object.hasOwn(CHECKOUT_ERROR_MESSAGES, code))
    return CHECKOUT_ERROR_MESSAGES[code as CheckoutErrorCode]
  return "Something went wrong. Please try again."
}
