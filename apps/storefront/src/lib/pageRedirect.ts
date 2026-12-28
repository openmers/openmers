import { RpcError } from "@openmers/contract/client"
import { isShortAddress } from "@openmers/contract/shortAddress"
import { type ChannelInfo, createShopApi } from "./api"
import { findPage, movedTo, type Page } from "./findPage"
import { requestAddresses } from "./requestHost"
import { buildPath } from "./routes"

type Target = { to: string; status: 301 | 302 }

/** The address of a page, and the other form of it that leads there: a redirect may be written for either. */
function formsOf(page: Page, info: ChannelInfo): string[] {
  const { lang, section, slug } = page
  const long = requestAddresses.run(undefined, () => buildPath(page, info.defaultLang))
  const { short, clashes } = info.addresses ?? { short: false, clashes: {} }
  // Without short addresses it is not known here whether a product has the collection's slug.
  const hasShort = section === "products" || (section === "collections" && short)
  if (!section || !slug || !hasShort) return [long]
  if (!isShortAddress({ short: true, clashes }, section, lang, slug)) return [long]
  return [long, buildPath({ lang, slug }, info.defaultLang)]
}

/**
 * Where the merchant sends visitors of this address, although a page is there. Followed to its end, so
 * that it takes one step; redirects that lead back to where they started are left out.
 */
export async function pageRedirect(
  from: { path: string } | { page: Page },
  info: ChannelInfo,
): Promise<Target | null> {
  const api = createShopApi(info.defaultLang)
  const seen = new Set<string>()
  let forms = "page" in from ? formsOf(from.page, info) : [from.path]
  let target = null as Target | null
  while (!forms.some((form) => seen.has(form))) {
    for (const form of forms) seen.add(form)
    const [path = "/", also] = forms
    const found = await api.catalog.pageRedirect({ path, ...(also ? { also } : {}) })
    if (found.to === null) return target
    target = { to: found.to, status: target?.status ?? found.status }
    let next = await findPage({ pathname: target.to, search: "" }, info)
    // An earlier address, or one in the form the shop does not use.
    for (let step = 0; "redirect" in next && step < 3; step++) {
      target.to = next.redirect
      next = await findPage({ pathname: target.to, search: "" }, info)
    }
    if ("redirect" in next) return null
    if (!next.page?.slug) return target
    forms = formsOf(next.page, info)
  }
  return null
}

/** The answer for `pageRedirect`, query kept. A page is still shown when the lookup fails. */
export async function redirectAnswer(
  from: Parameters<typeof pageRedirect>[0],
  info: ChannelInfo,
  search: string,
): Promise<Response | null> {
  try {
    const target = await pageRedirect(from, info)
    return target && movedTo(target.to + search, target.status)
  } catch (error) {
    console.error("redirect lookup", error)
    return null
  }
}

/** Where an address without a page leads, if the merchant wrote it down. */
export const missingRedirect = (path: string, lang: string): Promise<Target | null> =>
  createShopApi(lang)
    .catalog.redirect({ path })
    .catch((error: unknown) => {
      if (error instanceof RpcError && error.code === "NOT_FOUND") return null
      throw error
    })
