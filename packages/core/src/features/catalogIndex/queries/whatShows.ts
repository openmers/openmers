import { isShopWord, sectionOf } from "@openmers/contract/shortAddress"
import { findPlace } from "./addresses"
import { getShopPage } from "./page"
import { getShopPost } from "./post"
import type { CatalogIndexCtx } from "./shared"

type Shown = "product" | "collection" | "page" | "post" | "shop"

const decoded = (part: string) => {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}

/**
 * What a visitor of this path sees now: a record that is live, one of the shop's own pages, or nothing.
 * An earlier slug counts as nothing, since it only leads elsewhere.
 */
export async function whatShows(ctx: CatalogIndexCtx, path: string): Promise<Shown | null> {
  const parts = path.split("/").filter(Boolean).map(decoded)
  const lang = ctx.channel.langs.find((item) => item.toLowerCase() === parts[0]?.toLowerCase())
  if (lang) parts.shift()
  const [first, slug, ...rest] = parts
  const inLang = { ...ctx, lang: lang ?? ctx.channel.defaultLang }
  if (first === undefined) return "shop"
  const section = sectionOf(first)
  if (slug === undefined || !section) {
    if (isShopWord(first)) return "shop"
    if (slug !== undefined) return null
    const place = await findPlace(inLang, { slug: first })
    return place?.slug === first ? place.kind : null
  }
  if (rest.length > 0) return null
  if (section === "pages") return (await getShopPage(inLang, slug)) ? "page" : null
  if (section === "blog") return (await getShopPost(inLang, slug)) ? "post" : null
  const kind = section === "products" ? "product" : "collection"
  return (await findPlace(inLang, { slug, kind }))?.slug === slug ? kind : null
}
