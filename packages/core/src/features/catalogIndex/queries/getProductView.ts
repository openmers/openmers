import { sql } from "drizzle-orm"
import { parseJsonOr } from "../../../lib/json"
import { safeDescription } from "../../../lib/sanitize"
import { type AtomicStatement, type Storage, sqlStatement } from "../../../platform"
import { imageView, type StoredImage } from "../../media"
import type { CatalogIndexCtx } from "./shared"

/** Product page: one `product_view` row by its PK `(channel_id, lang, slug)`. */
export function getProductViewQuery(input: {
  channelId: number
  lang: string
  slug: string
}): AtomicStatement {
  return sqlStatement(sql`SELECT pv.data AS data, p.robots AS robots FROM product_view pv
    JOIN products p ON p.id = pv.product_id
    WHERE pv.channel_id = ${input.channelId} AND pv.lang = ${input.lang} AND pv.slug = ${input.slug}`)
}

type View = Record<string, unknown> & {
  description?: string | null
  images?: StoredImage[]
  /** Storage keys. */
  videos?: string[]
  variants?: { images?: StoredImage[] }[]
  hreflang?: { lang: string }[]
}

/** Stored image refs → ready URLs + `srcset`; keys stay inside (the CDN base may change without a reindex). */
function withImageUrls(storage: Pick<Storage, "url">, view: View): Record<string, unknown> {
  const urls = (list: StoredImage[] | undefined) => (list ?? []).map((i) => imageView(storage, i))
  return {
    ...view,
    images: urls(view.images),
    videos: (view.videos ?? []).map((key) => ({ url: storage.url(key) })),
    variants: (view.variants ?? []).map((v) => ({ ...v, images: urls(v.images) })),
  }
}

/** The ready presentation model, or `null` (unknown slug, other channel, unpublished). One round trip. */
export async function getProductView(
  ctx: CatalogIndexCtx,
  slug: string,
): Promise<Record<string, unknown> | null> {
  const [rows = []] = await ctx.platform.batch([
    getProductViewQuery({ channelId: ctx.channel.id, lang: ctx.lang, slug }),
  ])
  const row = rows[0]
  const data = row?.data
  // a corrupt row reads as missing (404) rather than a 500
  const view = typeof data === "string" ? parseJsonOr<View | null>(data, null) : null
  if (!view || typeof view !== "object") return null
  // A page in borrowed text repeats the original's: shoppers may open it, search engines should not.
  const translated = view.hreflang?.some((l) => l.lang === ctx.lang) ?? true
  return {
    ...withImageUrls(ctx.platform.storage, view),
    description: safeDescription(view.description ?? null),
    robots: row?.robots ?? (translated ? null : "noindex"),
  }
}
