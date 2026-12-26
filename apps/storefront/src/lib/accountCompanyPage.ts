import { RpcError } from "@openmers/contract/client"
import {
  companyErrorMessage,
  companyStatusMessage,
  emptyCompanyForm,
  toCompanyMembershipModel,
} from "./accountCompany"
import { runApplyCompany } from "./accountCompanyActions"
import type { AccountCompanyResult } from "./accountCompanyView"
import { accountCompanyPath, accountPath, resolveAccountRoute } from "./accountRoutes"
import { createShopApi, getChannelInfo } from "./api"
import { checkoutPath } from "./checkoutRoutes"
import { runApprovalAction, toApprovalModel } from "./companyApprovals"
import { signInTo } from "./nextPath"
import { langInPath } from "./pageAddress"
import { copyResponseCookies, type VisitorContext, visitorFrom } from "./visitor"

// Request handling for the company application page (root + language-prefixed). Templates only print
// a prebuilt model; the POST redirects with known codes.

export type AccountCompanyContext = VisitorContext & {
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

async function resolve(
  Astro: AccountCompanyContext,
): Promise<{ lang: string; defaultLang: string } | { response: Response } | AccountCompanyResult> {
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
    const location = `${accountCompanyPath(info.defaultLang, info.defaultLang)}${Astro.url.search}`
    return {
      response: new Response(null, {
        status,
        headers: { location, "cache-control": "no-store", "referrer-policy": "same-origin" },
      }),
    }
  }
  return { lang: route.lang, defaultLang: info.defaultLang }
}

/** `/account/company`: application form, or the current membership status. */
export async function handleAccountCompany(
  Astro: AccountCompanyContext,
): Promise<AccountCompanyResult> {
  const resolved = await resolve(Astro)
  if ("response" in resolved) return resolved
  if ("view" in resolved) return resolved

  const { lang, defaultLang } = resolved
  const visitor = visitorFrom(Astro)
  const api = createShopApi(lang, visitor)
  const companyPath = accountCompanyPath(lang, defaultLang)
  const signInPath = signInTo(accountPath(lang, defaultLang, "signIn"), companyPath)
  const context = { companyPath, signInPath }

  try {
    if (Astro.request.method === "POST") {
      const formData = await Astro.request.formData()
      const result = formData.has("id")
        ? await runApprovalAction(formData, api, {
            ...context,
            checkoutPath: checkoutPath(lang, defaultLang),
          })
        : await runApplyCompany(formData, api, context)
      return { response: redirectWithCookies(visitor, result.location, result.status) }
    }

    const { companies } = await api.account.company.get()
    const approvals = companies.length > 0 ? (await api.account.company.approvals.list()).items : []
    copyResponseCookies(visitor, Astro.response.headers)
    return {
      view: "company",
      props: {
        lang,
        defaultLang,
        canonicalPath: companyPath,
        title: "Company account",
        description: "Company account",
        accountPath: accountPath(lang, defaultLang),
        companyPath,
        signInPath,
        statusMessage: companyStatusMessage(Astro.url.searchParams.get("status")),
        errorMessage: companyErrorMessage(Astro.url.searchParams.get("error")),
        memberships: companies.map(toCompanyMembershipModel),
        form: emptyCompanyForm(),
        approvals: approvals.map((item) => toApprovalModel(item, lang)),
      },
    }
  } catch (error) {
    if (isCode(error, UNAUTHENTICATED)) {
      return { response: redirectWithCookies(visitor, signInPath, 302) }
    }
    throw error
  }
}
