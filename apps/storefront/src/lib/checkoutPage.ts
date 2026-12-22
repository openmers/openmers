import type { CheckoutFields } from "@openmers/contract"
import { RpcError } from "@openmers/contract/client"
import { accountPath } from "./accountRoutes"
import { checkoutAddressFieldErrors } from "./addressFormErrors"
import { type ChannelInfo, createShopApi, getChannelInfo } from "./api"
import { type CheckoutActionContext, runCheckoutAction } from "./checkout"
import { type AccountFill, fillFromAccount, rememberFirstAddress } from "./checkoutAccount"
import { readSubmittedForm } from "./checkoutForm"
import { toInstructionsModel } from "./checkoutInstructions"
import { type CheckoutKind, type CheckoutRoute, resolveCheckoutRoute } from "./checkoutRoutes"
import {
  type CheckoutProps,
  type CheckoutReturnProps,
  checkoutErrorMessage,
  companyOptions,
  DEFAULT_CHECKOUT_FIELDS,
  toCheckoutModel,
} from "./checkoutView"
import { signInTo } from "./nextPath"
import { copyResponseCookies, type VisitorContext, visitorFrom } from "./visitor"

// Shared request handling for the four checkout page files (root + language-prefixed). It returns a
// Response for redirects/errors or the props a template renders; the pages stay thin.

export type CheckoutPageContext = VisitorContext & {
  request: { method: string; headers: Headers; formData: () => Promise<FormData> }
  url: URL
  params: Record<string, string | undefined>
  response: { status: number; headers: Headers }
  redirect: (location: string, status?: number) => Response
}

export type CheckoutPageResult =
  | { response: Response }
  | { view: "missing"; lang: string; defaultLang: string }
  | { view: "checkout"; props: CheckoutProps }
  | { view: "return"; props: CheckoutReturnProps }

const MISSING_STATUS = 404
/** Same cap as `shop.checkout.return` input `reservation`. */
const RESERVATION_MAX_LENGTH = 64
const ADDRESS_ERROR_CODES = new Set(["email_required", "address_invalid", "billing_invalid"])

function missing(
  Astro: CheckoutPageContext,
  lang: string,
  defaultLang: string,
): CheckoutPageResult {
  Astro.response.status = MISSING_STATUS
  return { view: "missing", lang, defaultLang }
}

function redirectWithCookies(
  visitor: ReturnType<typeof visitorFrom>,
  location: string,
  status: number,
): Response {
  const headers = new Headers({ location, "cache-control": "no-store" })
  copyResponseCookies(visitor, headers)
  return new Response(null, { status, headers })
}

async function handleCheckout(
  Astro: CheckoutPageContext,
  route: CheckoutRoute,
  info: ChannelInfo,
): Promise<CheckoutPageResult> {
  const visitor = visitorFrom(Astro)
  const extraHeaders: Record<string, string> = {}
  const api = createShopApi(route.lang, visitor, extraHeaders)
  const base = {
    lang: route.lang,
    defaultLang: info.defaultLang,
    canonicalPath: route.checkoutPath,
    title: "Checkout",
    description: "Checkout",
    checkoutPath: route.checkoutPath,
    cartPath: route.cartPath,
  }

  let formError: { code: string; formData: FormData } | null = null
  if (Astro.request.method === "POST") {
    const context: CheckoutActionContext = {
      checkoutPath: route.checkoutPath,
      cartPath: route.cartPath,
      headers: extraHeaders,
    }
    const formData = await Astro.request.formData()
    const result = await runCheckoutAction(formData, api, context)
    if (result.kind === "redirect") {
      if (formData.get("action") === "address") await rememberFirstAddress(api, formData)
      return { response: redirectWithCookies(visitor, result.location, 303) }
    }
    if (result.kind === "error") {
      if (!ADDRESS_ERROR_CODES.has(result.code)) {
        return { response: redirectWithCookies(visitor, result.location, 303) }
      }
      formError = { code: result.code, formData }
    } else {
      copyResponseCookies(visitor, Astro.response.headers)
      return {
        view: "checkout",
        props: {
          ...base,
          idempotencyKey: "",
          errorMessage: null,
          fieldErrors: {},
          checkout: null,
          edit: null,
          savedAddresses: [],
          signInPath: null,
          state: result.kind,
          instructions:
            result.kind === "pending" ? toInstructionsModel(result.instructions, route.lang) : null,
          orderNumber: result.kind === "placed" ? result.orderNumber : null,
        },
      }
    }
  }

  let companies: { id: string; name: string; status: string; role: string }[] = []
  let storeCredit: { balance: number; currency: string } | null = null
  try {
    companies = (await api.account.company.get()).companies
  } catch (error) {
    if (!(error instanceof RpcError && error.code === "UNAUTHENTICATED")) throw error
  }
  // Reserve prices the order with the chosen company's list, so the page shows that same price.
  const company =
    companyOptions(companies, Astro.url.searchParams.get("company")).find((o) => o.selected)?.id ??
    null
  const data = company ? await api.checkout.cart({ company }) : await api.cart.get()
  try {
    if (data.cart) {
      const credit = await api.account.credit.get({ currency: data.cart.currency })
      if (credit.balance > 0) storeCredit = credit
    }
  } catch (error) {
    if (!(error instanceof RpcError && error.code === "UNAUTHENTICATED")) throw error
  }
  copyResponseCookies(visitor, Astro.response.headers)
  if (!data.cart || data.cart.lines.length === 0) {
    return { response: redirectWithCookies(visitor, route.cartPath, 302) }
  }
  const errorCode = formError?.code ?? Astro.url.searchParams.get("error")
  const fields: CheckoutFields = info.checkoutFields ?? DEFAULT_CHECKOUT_FIELDS
  const checkout = toCheckoutModel(data.cart, route.lang, companies, storeCredit, fields, company)
  const account: AccountFill =
    checkout && !formError
      ? await fillFromAccount(api, checkout, Astro.url.searchParams.get("address"))
      : { filled: false, options: [] }
  if (checkout && !checkout.address.country) checkout.address.country = info.country ?? ""
  // Only the address form carries the email/address fields; a failed place/shipping step re-renders
  // the values already saved on the cart instead of blanking them with an order form's fields.
  if (checkout && formError && formError.formData.get("action") === "address") {
    const submitted = readSubmittedForm(formError.formData)
    checkout.email = submitted.email
    checkout.address = submitted.address
    checkout.billing = submitted.billing
    checkout.hasBillingAddress = submitted.hasBillingAddress
  }
  return {
    view: "checkout",
    props: {
      ...base,
      idempotencyKey: crypto.randomUUID(),
      errorMessage: checkoutErrorMessage(errorCode),
      fieldErrors: checkoutAddressFieldErrors(
        errorCode,
        checkout ? { address: checkout.address, billing: checkout.billing, fields } : null,
      ),
      checkout,
      // a form filled from the account is not saved on the cart yet
      edit: account.filled ? "address" : Astro.url.searchParams.get("edit"),
      savedAddresses: account.options,
      signInPath: account.guest
        ? signInTo(accountPath(route.lang, info.defaultLang, "signIn"), route.checkoutPath)
        : null,
      state: "form",
      instructions: null,
      orderNumber: null,
    },
  }
}

async function handleReturn(
  Astro: CheckoutPageContext,
  route: CheckoutRoute,
  info: ChannelInfo,
): Promise<CheckoutPageResult> {
  const reservation = Astro.url.searchParams.get("reservation")?.trim() ?? ""
  const base = {
    lang: route.lang,
    defaultLang: info.defaultLang,
    canonicalPath: route.returnPath,
    title: "Payment return",
    description: "Payment return",
    reservation,
    returnPath: route.returnPath,
    checkoutPath: route.checkoutPath,
    cartPath: route.cartPath,
  }
  // The contract rejects empty and overlong ids; no such reservation can exist, so answer 404 here.
  if (!reservation || reservation.length > RESERVATION_MAX_LENGTH) {
    Astro.response.status = MISSING_STATUS
    return {
      view: "return",
      props: { ...base, reservation: "", status: "not_found", orderNumber: null },
    }
  }

  const visitor = visitorFrom(Astro)
  const api = createShopApi(route.lang, visitor)
  try {
    const result = await api.checkout.return({ reservation })
    copyResponseCookies(visitor, Astro.response.headers)
    return {
      view: "return",
      props: { ...base, status: result.status, orderNumber: result.order?.number ?? null },
    }
  } catch (error) {
    if (error instanceof RpcError && error.code === "NOT_FOUND") {
      Astro.response.status = MISSING_STATUS
      return { view: "return", props: { ...base, status: "not_found", orderNumber: null } }
    }
    throw error
  }
}

/** Language guard + POST/GET handling for one checkout page (`kind` picks the route suffix). */
export async function handleCheckoutPage(
  Astro: CheckoutPageContext,
  kind: CheckoutKind,
): Promise<CheckoutPageResult> {
  const info = await getChannelInfo()
  Astro.response.headers.set("cache-control", "no-store")
  const resolved = resolveCheckoutRoute(Astro.params.lang, info, kind)
  if (resolved && "redirect" in resolved)
    return { response: Astro.redirect(resolved.redirect, 301) }
  if (!resolved) return missing(Astro, info.defaultLang, info.defaultLang)
  return kind === "return"
    ? handleReturn(Astro, resolved.route, info)
    : handleCheckout(Astro, resolved.route, info)
}
