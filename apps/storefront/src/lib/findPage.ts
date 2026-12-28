import { RpcError } from "@openmers/contract/client"
import { isShortAddress } from "@openmers/contract/shortAddress"
import { type ChannelInfo, createShopApi } from "./api"
import { buildPath, parsePath, type Section } from "./routes"

export type Page = { lang: string; section?: Section; slug?: string; tag?: string }

const KIND = { products: "product", collections: "collection" } as const
const SECTION = { product: "products", collection: "collections" } as const

/**
 * What an address shows. A product or collection has one address, short or with its section as the
 * shop chose; the other one, and an earlier slug, lead there. `null` = nothing is known here.
 */
export async function findPage(
  url: Pick<URL, "pathname" | "search">,
  info: ChannelInfo,
): Promise<{ page: Page | null } | { redirect: string }> {
  const parsed = parsePath(url.pathname, info)
  if (!parsed) return { page: null }
  if ("redirect" in parsed) return { redirect: parsed.redirect + url.search }
  const { lang, section, slug } = parsed
  if (slug === undefined) return { page: parsed }
  const kind = section === "products" || section === "collections" ? KIND[section] : undefined
  // Written with its section where the shop has it without one.
  const outdated = section !== undefined && isShortAddress(info.addresses, section, lang, slug)
  if (section && !outdated) return { page: parsed }
  const place = await createShopApi(lang)
    .catalog.place({ slug, ...(kind ? { kind } : {}) })
    .catch((error: unknown) => {
      if (error instanceof RpcError && error.code === "NOT_FOUND") return null
      throw error
    })
  if (!place) return { page: section ? parsed : null }
  const page = { lang, section: SECTION[place.kind], slug: place.slug }
  const path = buildPath(page, info.defaultLang)
  const here = buildPath({ lang, slug }, info.defaultLang)
  return outdated || path !== here ? { redirect: path + url.search } : { page }
}

/** Browsers must not keep it: when the shop goes back to the other form, two kept ones would loop. */
export const movedTo = (location: string, status: 301 | 302 = 301) =>
  new Response(null, {
    status,
    headers: { location, "cache-control": "no-cache" },
  })
