import { RpcError } from "@openmers/contract/client"
import {
  addressErrorMessage,
  addressFormFromFormData,
  addressStatusMessage,
  emptyAddressForm,
  toAddressFormModel,
  toAddressRows,
} from "./accountAddresses"
import { runListAction, runUpdateAddress } from "./accountAddressesActions"
import type { AccountAddressesResult } from "./accountAddressesView"
import {
  accountAddressesPath,
  accountAddressPath,
  accountPath,
  resolveAccountRoute,
} from "./accountRoutes"
import { accountAddressFieldErrors } from "./addressFormErrors"
import { createShopApi, getChannelInfo } from "./api"
import { signInTo } from "./nextPath"
import { langInPath } from "./pageAddress"
import { copyResponseCookies, type VisitorContext, visitorFrom } from "./visitor"

// Request handling for the list and edit address pages (root + language-prefixed). Templates only
// print a prebuilt model; writes are POST and redirect with known codes.

export type AccountAddressesContext = VisitorContext & {
  request: { method: string; headers: Headers; formData: () => Promise<FormData> }
  url: URL
  params: Record<string, string | undefined>
  response: { status: number; headers: Headers }
}

const MISSING_STATUS = 404
const UNAUTHENTICATED = "UNAUTHENTICATED"

function isCode(error: unknown, code: string): boolean {
  return error instanceof RpcError && error.code === code
}

function redirectWithCookies(
  visitor: ReturnType<typeof visitorFrom>,
  location: string,
  status: number,
): Response {
  const headers = new Headers({
    location,
    "cache-control": "no-store",
    "referrer-policy": "same-origin",
  })
  copyResponseCookies(visitor, headers)
  return new Response(null, { status, headers })
}

function signInFor(lang: string, defaultLang: string): string {
  return signInTo(accountPath(lang, defaultLang, "signIn"), accountAddressesPath(lang, defaultLang))
}

type Resolved =
  | { info: Awaited<ReturnType<typeof getChannelInfo>>; lang: string; defaultLang: string }
  | { response: Response }
  | AccountAddressesResult

/** Language guard shared by both pages; a default-language prefix redirects, unknown 404s. */
async function resolve(
  Astro: AccountAddressesContext,
  target: (defaultLang: string) => string,
): Promise<Resolved> {
  const info = await getChannelInfo()
  Astro.response.headers.set("cache-control", "no-store")
  Astro.response.headers.set("referrer-policy", "same-origin")
  Astro.response.headers.set("x-robots-tag", "noindex")
  const route = resolveAccountRoute(langInPath(Astro), info)
  if (route === null) {
    Astro.response.status = MISSING_STATUS
    return { view: "missing", lang: info.defaultLang, defaultLang: info.defaultLang }
  }
  if ("redirect" in route) {
    const status = Astro.request.method === "GET" ? 301 : 308
    const location = `${target(info.defaultLang)}${Astro.url.search}`
    return {
      response: new Response(null, {
        status,
        headers: { location, "cache-control": "no-store", "referrer-policy": "same-origin" },
      }),
    }
  }
  return { info, lang: route.lang, defaultLang: info.defaultLang }
}

/** `/account/addresses`: list + create/delete/set-default forms. */
export async function handleAccountAddresses(
  Astro: AccountAddressesContext,
): Promise<AccountAddressesResult> {
  const resolved = await resolve(Astro, (defaultLang) =>
    accountAddressesPath(defaultLang, defaultLang),
  )
  if ("response" in resolved) return resolved
  if ("view" in resolved) return resolved

  const { lang, defaultLang, info } = resolved
  const visitor = visitorFrom(Astro)
  const api = createShopApi(lang, visitor)
  const addressesPath = accountAddressesPath(lang, defaultLang)
  const context = {
    listPath: addressesPath,
    editPath: addressesPath,
    signInPath: signInFor(lang, defaultLang),
  }

  try {
    let submitted: ReturnType<typeof addressFormFromFormData> | null = null
    if (Astro.request.method === "POST") {
      const formData = await Astro.request.formData()
      const result = await runListAction(formData, api, context)
      if (result.kind === "missing") {
        Astro.response.status = MISSING_STATUS
        return { view: "missing", lang, defaultLang }
      }
      if (result.location !== `${addressesPath}?error=invalid`) {
        return { response: redirectWithCookies(visitor, result.location, result.status) }
      }
      submitted = addressFormFromFormData(formData)
    }

    const list = await api.account.addresses.list()
    copyResponseCookies(visitor, Astro.response.headers)
    const form = submitted ?? { ...emptyAddressForm(), country: info.country ?? "" }
    const errorCode = submitted ? "invalid" : Astro.url.searchParams.get("error")
    return {
      view: "list",
      props: {
        lang,
        defaultLang,
        canonicalPath: addressesPath,
        title: "Your addresses",
        description: "Your addresses",
        accountPath: accountPath(lang, defaultLang),
        addressesPath,
        signInPath: signInFor(lang, defaultLang),
        version: list.version,
        rows: toAddressRows(list.items, lang, defaultLang),
        form,
        statusMessage: submitted
          ? null
          : addressStatusMessage(Astro.url.searchParams.get("status")),
        errorMessage: addressErrorMessage(errorCode),
        fieldErrors: accountAddressFieldErrors(errorCode, form),
      },
    }
  } catch (error) {
    if (isCode(error, UNAUTHENTICATED)) {
      return { response: redirectWithCookies(visitor, signInFor(lang, defaultLang), 302) }
    }
    throw error
  }
}

/** `/account/addresses/[id]`: prefilled edit form + update. */
export async function handleAccountAddress(
  Astro: AccountAddressesContext,
): Promise<AccountAddressesResult> {
  const id = Astro.params.id ?? ""
  const resolved = await resolve(Astro, (defaultLang) =>
    accountAddressPath(defaultLang, defaultLang, id),
  )
  if ("response" in resolved) return resolved
  if ("view" in resolved) return resolved

  const { lang, defaultLang } = resolved
  const visitor = visitorFrom(Astro)
  const api = createShopApi(lang, visitor)
  const addressesPath = accountAddressesPath(lang, defaultLang)
  const editPath = accountAddressPath(lang, defaultLang, id)
  const context = {
    listPath: addressesPath,
    editPath,
    signInPath: signInFor(lang, defaultLang),
  }

  try {
    let submitted: ReturnType<typeof addressFormFromFormData> | null = null
    if (Astro.request.method === "POST") {
      const formData = await Astro.request.formData()
      const result = await runUpdateAddress(formData, api, context, id)
      if (result.kind === "missing") {
        Astro.response.status = MISSING_STATUS
        return { view: "missing", lang, defaultLang }
      }
      if (result.location !== `${editPath}?error=invalid`) {
        return { response: redirectWithCookies(visitor, result.location, result.status) }
      }
      submitted = addressFormFromFormData(formData)
    }

    const list = await api.account.addresses.list()
    const item = list.items.find((candidate) => candidate.id === id)
    if (!item) {
      Astro.response.status = MISSING_STATUS
      return { view: "missing", lang, defaultLang }
    }
    copyResponseCookies(visitor, Astro.response.headers)
    const form = submitted ?? toAddressFormModel(item)
    const errorCode = submitted ? "invalid" : Astro.url.searchParams.get("error")
    return {
      view: "edit",
      props: {
        lang,
        defaultLang,
        canonicalPath: editPath,
        title: "Edit address",
        description: "Edit address",
        accountPath: accountPath(lang, defaultLang),
        addressesPath,
        signInPath: signInFor(lang, defaultLang),
        id,
        version: list.version,
        form,
        statusMessage: submitted
          ? null
          : addressStatusMessage(Astro.url.searchParams.get("status")),
        errorMessage: addressErrorMessage(errorCode),
        fieldErrors: accountAddressFieldErrors(errorCode, form),
      },
    }
  } catch (error) {
    if (isCode(error, UNAUTHENTICATED)) {
      return { response: redirectWithCookies(visitor, signInFor(lang, defaultLang), 302) }
    }
    throw error
  }
}
