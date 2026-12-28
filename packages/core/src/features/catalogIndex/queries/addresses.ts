import type { ShopAddresses } from "@openmers/contract/shortAddress"
import { collectionChannels, collections, collectionTranslations, productView } from "@openmers/db"
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm"
import { sqlStatement } from "../../../platform"
import { getAddressSettings } from "../../settings"
import { resolveCollectionSlugQuery } from "./collection"
import { resolveSlugQuery } from "./resolveSlug"
import type { CatalogIndexCtx } from "./shared"

/** The shop's kind of addresses, with the collections whose short one belongs to a product. */
export async function loadShopAddresses({
  platform: { db },
  channel,
}: Pick<CatalogIndexCtx, "platform" | "channel">): Promise<ShopAddresses> {
  const { short } = await getAddressSettings(db, channel.id)
  if (!short) return { short, clashes: {} }
  const ct = collectionTranslations
  const rows = await db
    .selectDistinct({ lang: productView.lang, slug: ct.slug })
    .from(ct)
    .innerJoin(collections, and(eq(collections.id, ct.collectionId), isNull(collections.deletedAt)))
    .innerJoin(
      collectionChannels,
      and(
        eq(collectionChannels.collectionId, ct.collectionId),
        eq(collectionChannels.channelId, channel.id),
      ),
    )
    .innerJoin(
      productView,
      and(
        eq(productView.channelId, channel.id),
        inArray(productView.lang, [...channel.langs]),
        eq(productView.slug, ct.slug),
      ),
    )
    // A collection without a translation shows, and is found by, its text in the shop's language.
    .where(or(eq(ct.lang, productView.lang), eq(ct.lang, channel.defaultLang)))
  const clashes: Record<string, string[]> = {}
  for (const { lang, slug } of rows) clashes[lang] = [...(clashes[lang] ?? []), slug]
  return { short, clashes }
}

export type Place = { kind: "product" | "collection"; slug: string }

/**
 * What a slug names in this channel and language: a product before a collection, a current slug before
 * an earlier one, whose current one is given then. `kind` asks for one of the two only.
 */
export async function findPlace(
  ctx: CatalogIndexCtx,
  { slug, kind }: { slug: string; kind?: Place["kind"] },
): Promise<Place | null> {
  const at = { channelId: ctx.channel.id, lang: ctx.lang, slug }
  const steps = [
    {
      kind: "product" as const,
      query: sqlStatement(sql`SELECT slug FROM product_view
        WHERE channel_id = ${at.channelId} AND lang = ${at.lang} AND slug = ${slug}`),
    },
    {
      kind: "collection" as const,
      query: sqlStatement(sql`SELECT ct.slug FROM collection_translations ct
        JOIN collections c ON c.id = ct.collection_id AND c.deleted_at IS NULL
        JOIN collection_channels cc ON cc.collection_id = c.id AND cc.channel_id = ${at.channelId}
        WHERE ct.slug = ${slug} AND ct.lang IN (${at.lang}, ${ctx.channel.defaultLang}) LIMIT 1`),
    },
    { kind: "product" as const, query: resolveSlugQuery(at) },
    { kind: "collection" as const, query: resolveCollectionSlugQuery(at) },
  ].filter((step) => !kind || step.kind === kind)
  const results = await ctx.platform.batch(steps.map((step) => step.query))
  for (const [i, rows] of results.entries()) {
    const found = rows[0]?.slug
    const step = steps[i]
    if (step && typeof found === "string") return { kind: step.kind, slug: found }
  }
  return null
}
