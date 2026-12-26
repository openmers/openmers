import { RpcError } from "@openmers/contract/client"
import { blamesBillingAddress } from "./addressFormErrors"
import type { ShopClient } from "./api"
import { readAppFields } from "./checkoutAppFields"
import { askApproval } from "./checkoutApproval"
import { appRefusal, type CheckoutErrorCode, mapError } from "./checkoutErrors"
import { setPickup } from "./checkoutPickup"
import type { PlacedOrder } from "./checkoutRoutes"
import { readTip } from "./checkoutTip"

// JS-free checkout mutations. `runCheckoutAction` is pure orchestration over the step forms and the
// shop client, so every step and every reserve outcome is unit-tested without Astro.

export type { CheckoutErrorCode }

export type CheckoutActionResult =
  | { kind: "redirect"; location: string }
  | { kind: "pending"; instructions: Record<string, unknown>; emailed: boolean }
  | ({ kind: "placed" } & PlacedOrder)
  | {
      kind: "error"
      code: CheckoutErrorCode
      location: string
      refusal?: ReturnType<typeof appRefusal>
    }

export type CheckoutActionContext = {
  checkoutPath: string
  cartPath: string
  companyPath: string
  /** Headers merged into each API request; the reserve step writes the `Idempotency-Key` here. */
  headers: Record<string, string>
}

type AddressInput = {
  firstName?: string
  lastName?: string
  company?: string
  addressLine1: string
  addressLine2?: string
  city: string
  region?: string
  district?: string
  postalCode?: string
  country: string
  phone?: string
  taxId?: string
  taxIdType?: string
}

/** Optional address fields are omitted when blank, never sent as `""`. */
const OPTIONAL_ADDRESS_FIELDS = [
  "firstName",
  "lastName",
  "company",
  "addressLine2",
  "region",
  "district",
  "postalCode",
  "phone",
  "taxId",
  "taxIdType",
] as const

/** Every billing field, used to tell an untouched section apart from a partially filled one. */
const BILLING_FIELDS = ["addressLine1", "city", "country", ...OPTIONAL_ADDRESS_FIELDS] as const

function field(formData: FormData, name: string): string {
  const value = formData.get(name)
  return typeof value === "string" ? value.trim() : ""
}

function intField(formData: FormData, name: string): number | undefined {
  const raw = field(formData, name)
  return /^\d+$/.test(raw) ? Number(raw) : undefined
}

function addressInput(formData: FormData, prefix = ""): AddressInput | null {
  const read = (name: string) => field(formData, `${prefix}${name}`)
  const addressLine1 = read("addressLine1")
  const city = read("city")
  const country = read("country").toUpperCase()
  if (!addressLine1 || !city || !/^[A-Z]{2}$/.test(country)) return null
  const address: AddressInput = { addressLine1, city, country }
  for (const key of OPTIONAL_ADDRESS_FIELDS) {
    const value = read(key)
    if (value) address[key] = value
  }
  return address
}

/**
 * `null`: the section is empty, so billing stays equal to shipping.
 * `"invalid"`: some billing fields are filled but the required address is incomplete.
 */
function billingAddressInput(formData: FormData): AddressInput | null | "invalid" {
  const touched = BILLING_FIELDS.some((key) => field(formData, `billing_${key}`) !== "")
  if (!touched) return null
  return addressInput(formData, "billing_") ?? "invalid"
}

/** Only `https:` or localhost `http:` provider URLs are followed (no open redirect to other schemes). */
export function safeRedirectUrl(raw: string): string | null {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol === "https:") return url.toString()
  const local =
    url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]"
  if (url.protocol === "http:" && local) return url.toString()
  return null
}

function fail(context: CheckoutActionContext, code: CheckoutErrorCode): CheckoutActionResult {
  return { kind: "error", code, location: `${context.checkoutPath}?error=${code}` }
}

async function setAddress(
  formData: FormData,
  api: ShopClient,
  context: CheckoutActionContext,
): Promise<CheckoutActionResult> {
  const email = field(formData, "email")
  if (!email) return fail(context, "email_required")
  const shipping = addressInput(formData)
  if (!shipping) return fail(context, "address_invalid")
  const billing = billingAddressInput(formData)
  if (billing === "invalid") return fail(context, "billing_invalid")
  try {
    const { cart } = await api.cart.setAddress({
      shipping,
      ...(billing ? { billing } : {}),
      email,
    })
    // One way to ship is no choice: take it, so the total is right at once.
    const [only, ...others] = cart?.shippingOptions ?? []
    if (only && others.length === 0 && cart?.shippingMethod !== only.id) {
      await api.cart.setShippingMethod({ method: only.id }).catch(() => undefined)
    }
    // land on the next step instead of the filled form at the top of the page
    const next = others.length > 0 ? "shipping" : "payment"
    return { kind: "redirect", location: `${context.checkoutPath}#${next}` }
  } catch (error) {
    const code = mapError(error, "address_invalid")
    const billingAtFault =
      code === "address_invalid" &&
      billing !== null &&
      error instanceof RpcError &&
      error.code === "INVALID_INPUT" &&
      blamesBillingAddress(shipping, billing, error.message)
    return fail(context, billingAtFault ? "billing_invalid" : code)
  }
}

async function setShipping(
  formData: FormData,
  api: ShopClient,
  context: CheckoutActionContext,
): Promise<CheckoutActionResult> {
  const method = field(formData, "method")
  if (!method) return fail(context, "shipping_failed")
  try {
    await api.cart.setShippingMethod({ method })
    return { kind: "redirect", location: `${context.checkoutPath}#payment` }
  } catch (error) {
    return fail(context, mapError(error, "shipping_failed"))
  }
}

async function placeOrder(
  formData: FormData,
  api: ShopClient,
  context: CheckoutActionContext,
): Promise<CheckoutActionResult> {
  const paymentMethod = field(formData, "paymentMethod")
  if (!paymentMethod) return fail(context, "payment_failed")
  // The render-time key makes a double submit land on the same reservation.
  const idempotencyKey = field(formData, "idempotencyKey") || crypto.randomUUID()
  context.headers["Idempotency-Key"] = idempotencyKey
  const version = intField(formData, "version")
  const total = intField(formData, "total")
  const note = field(formData, "note")
  const company = field(formData, "company")
  const useStoreCredit = field(formData, "useStoreCredit") === "1"
  const phoneCode = field(formData, "phoneCode")
  const appFields = readAppFields(formData)
  // Consents arrive as repeated checkbox values; the server decides which ones are required.
  const consents = formData
    .getAll("consents")
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean)
  try {
    const result = await api.checkout.reserve({
      paymentMethod,
      ...(company ? { company } : {}),
      ...(note ? { note } : {}),
      ...(consents.length > 0 ? { consents } : {}),
      ...(version === undefined ? {} : { version }),
      ...(total === undefined ? {} : { total }),
      ...(useStoreCredit ? { useStoreCredit: true } : {}),
      ...(phoneCode ? { phoneCode } : {}),
      ...(Object.keys(appFields).length > 0 ? { appFields } : {}),
    })
    if (result.next.kind === "redirect") {
      const location = safeRedirectUrl(result.next.url)
      return location ? { kind: "redirect", location } : fail(context, "payment_failed")
    }
    if (result.next.kind === "pending") {
      return result.next
    }
    return { kind: "placed", order: result.order, guestToken: result.guestToken }
  } catch (error) {
    const refusal = appRefusal(error)
    if (refusal) return { ...fail(context, "app_refused"), refusal } as CheckoutActionResult
    const failed = fail(context, mapError(error, "checkout_failed"))
    // keep the chosen company so the page re-renders with its prices
    return company && failed.kind === "error"
      ? { ...failed, location: `${failed.location}&company=${encodeURIComponent(company)}` }
      : failed
  }
}

/** Runs one checkout step and returns the next action for the page (redirect, render or error). */
export async function runCheckoutAction(
  formData: FormData,
  api: ShopClient,
  context: CheckoutActionContext,
): Promise<CheckoutActionResult> {
  const action = field(formData, "action")
  if (action === "address") return setAddress(formData, api, context)
  if (action === "pickup") return setPickup(formData, api, context)
  if (action === "shipping") return setShipping(formData, api, context)
  if (action === "tip") {
    const tip = readTip(formData)
    if (tip === undefined) return fail(context, "tip_invalid")
    try {
      await api.cart.setTip({ tip })
      return { kind: "redirect", location: `${context.checkoutPath}#tip` }
    } catch (error) {
      return fail(context, mapError(error, "tip_invalid"))
    }
  }
  if (action === "requestApproval") return askApproval(formData, api, context)
  if (action === "place") return placeOrder(formData, api, context)
  return fail(context, "checkout_failed")
}
