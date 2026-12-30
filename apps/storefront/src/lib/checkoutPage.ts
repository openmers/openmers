import type { CheckoutFields } from "@openmers/contract"
import { RpcError } from "@openmers/contract/client"
import { loadMarketingConsent, marketingAsked } from "./accountConsent"
import { accountCompanyPath, accountPath } from "./accountRoutes"
import { checkoutAddressFieldErrors } from "./addressFormErrors"
import { type ChannelInfo, createShopApi, getChannelInfo } from "./api"
import { type CheckoutActionContext, runCheckoutAction } from "./checkout"
import { type AccountFill, fillFromAccount, rememberFirstAddress } from "./checkoutAccount"
import { answerCookies, keepOrderForm, readAppFields, shownAnswers } from "./checkoutAppFields"
import {
  ADDRESS_ERROR_CODES,
  checkoutErrorMessage,
  ORDER_FORM_ERRORS,
  PHONE_CODE_ERRORS,
} from "./checkoutErrors"
import { readSubmittedForm } from "./checkoutForm"
import { pendingProps } from "./checkoutInstructions"
import { newsCookie, wantsNews } from "./checkoutNews"
import { handleReturn } from "./checkoutReturnPage"
import type { CheckoutReturnProps } from "./checkoutReturnView"
import {
  type CheckoutKind,
  type CheckoutRoute,
  placedOrderPath,
  resolveCheckoutRoute,
} from "./checkoutRoutes"
import { sampleCart } from "./checkoutSample"
import { toTipModel } from "./checkoutTip"
import {
  type CheckoutProps,
  companyOptions,
  DEFAULT_CHECKOUT_FIELDS,
  toCheckoutModel,
} from "./checkoutView"
import { signInTo } from "./nextPath"
import { langInPath } from "./pageAddress"
import {
  copyResponseCookies,
  redirectWithCookies,
  type VisitorContext,
  visitorFrom,
} from "./visitor"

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

export const MISSING_STATUS = 404

function formText(form: FormData | undefined, name: string): string {
  const value = form?.get(name)
  return typeof value === "string" ? value : ""
}

function missing(
  Astro: CheckoutPageContext,
  lang: string,
  defaultLang: string,
): CheckoutPageResult {
  Astro.response.status = MISSING_STATUS
  return { view: "missing", lang, defaultLang }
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

  let formError: {
    code: string
    formData: FormData
    refusal?: { field: string | null; message: string | null } | null
  } | null = null
  if (Astro.request.method === "POST") {
    const context: CheckoutActionContext = {
      checkoutPath: route.checkoutPath,
      cartPath: route.cartPath,
      companyPath: accountCompanyPath(route.lang, info.defaultLang),
      headers: extraHeaders,
    }
    const formData = await Astro.request.formData()
    const result = await runCheckoutAction(formData, api, context)
    if (result.kind === "redirect") {
      if (formData.get("action") === "address") {
        await rememberFirstAddress(api, formData)
        visitor.responseCookies?.push(
          newsCookie(formData.get("news") === "1"),
          ...answerCookies(Astro.request.headers, readAppFields(formData)),
        )
      }
      return { response: redirectWithCookies(visitor, result.location, 303) }
    }
    if (result.kind === "placed") {
      visitor.responseCookies?.push(newsCookie(false), ...answerCookies(Astro.request.headers, {}))
      const location = placedOrderPath(route.lang, info.defaultLang, result)
      return { response: redirectWithCookies(visitor, location, 303) }
    }
    if (result.kind === "error") {
      if (!ADDRESS_ERROR_CODES.has(result.code) && !ORDER_FORM_ERRORS.has(result.code)) {
        return { response: redirectWithCookies(visitor, result.location, 303) }
      }
      formError = { code: result.code, formData, refusal: result.refusal }
    } else {
      copyResponseCookies(visitor, Astro.response.headers)
      return {
        view: "checkout",
        props: {
          ...base,
          ...pendingProps(result, route.lang),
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
    companyOptions(
      companies,
      formText(formError?.formData, "company") || Astro.url.searchParams.get("company"),
    ).find((o) => o.selected)?.id ?? null
  const data =
    companies.length > 0
      ? await api.checkout.cart(company ? { company } : {})
      : { ...(await api.cart.get()), approval: "none" as const }
  // the admin shows its own look on a cart nobody filled
  if (!data.cart?.lines.length && Astro.url.searchParams.has("om_theme")) {
    data.cart = sampleCart(info)
  }
  try {
    if (data.cart) {
      const credit = await api.account.credit.get({ currency: data.cart.currency })
      if (credit.balance > 0) storeCredit = credit
    }
  } catch (error) {
    if (!(error instanceof RpcError && error.code === "UNAUTHENTICATED")) throw error
  }
  const [{ items: appFields, telegram }, consent] = await Promise.all([
    api.checkout.fields(),
    loadMarketingConsent(api),
  ])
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
  // Only the address form carries these; a failed later step shows what is saved on the cart.
  if (checkout && formError && formError.formData.get("action") === "address") {
    const submitted = readSubmittedForm(formError.formData)
    checkout.email = submitted.email
    checkout.address = submitted.address
    checkout.billing = submitted.billing
    checkout.hasBillingAddress = submitted.hasBillingAddress
  } else if (checkout && formError?.formData.has("billing_city")) {
    checkout.billing = readSubmittedForm(formError.formData).billing
    checkout.hasBillingAddress = formError.formData.get("billingSame") !== "1"
  }
  return {
    view: "checkout",
    props: {
      ...base,
      idempotencyKey: crypto.randomUUID(),
      // an app's own words, or the page's; both are shown as plain text
      errorMessage: formError?.refusal?.message ?? checkoutErrorMessage(errorCode),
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
      emailed: false,
      appFields,
      appAnswers: shownAnswers(Astro.request.headers, formError?.formData),
      approval: data.approval,
      kept:
        formError?.formData.get("action") === "place" ? keepOrderForm(formError.formData) : null,
      phoneCode:
        formError && PHONE_CODE_ERRORS.has(formError.code)
          ? { sent: formError.code === "phone_code_sent" }
          : null,
      refusedField: formError?.refusal?.field ?? null,
      ...marketingAsked(consent, telegram),
      billingSaved: Boolean(data.cart.billingAddress),
      wantsNews: wantsNews(Astro.request.headers, formError?.formData),
      tip: toTipModel(data.cart, info.tipPercents, route.lang),
    },
  }
}

/** Language guard + POST/GET handling for one checkout page (`kind` picks the route suffix). */
export async function handleCheckoutPage(
  Astro: CheckoutPageContext,
  kind: CheckoutKind,
): Promise<CheckoutPageResult> {
  const info = await getChannelInfo()
  Astro.response.headers.set("cache-control", "no-store")
  const resolved = resolveCheckoutRoute(langInPath(Astro), info, kind)
  if (resolved && "redirect" in resolved)
    return { response: Astro.redirect(resolved.redirect, 301) }
  if (!resolved) return missing(Astro, info.defaultLang, info.defaultLang)
  return kind === "return"
    ? handleReturn(Astro, resolved.route, info)
    : handleCheckout(Astro, resolved.route, info)
}
