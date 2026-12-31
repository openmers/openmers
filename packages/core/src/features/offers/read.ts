import {
  OFFER_CONFIGS,
  OFFER_KINDS,
  type OfferKind,
  type OfferStatus,
  offerAudience,
  offerProducts,
} from "@openmers/contract"
import { catalogIndex, offers } from "@openmers/db"
import { and, desc, eq, gt, inArray, isNull, lte, or } from "drizzle-orm"
import { inChunks } from "../../platform"
import { NO_STATS, statsOf } from "./stats"
import { type OfferCtx, OfferError, type OfferStatsView, type OfferView } from "./types"

export type OfferRow = typeof offers.$inferSelect

export function statusOf(
  { state, startsAt, endsAt }: Pick<OfferRow, "state" | "startsAt" | "endsAt">,
  now: number,
): OfferStatus {
  if (state !== "active") return state
  if (endsAt !== null && endsAt <= now) return "ended"
  return startsAt !== null && startsAt > now ? "scheduled" : "live"
}

const isKind = (kind: string): kind is OfferKind => OFFER_KINDS.includes(kind as OfferKind)

/** Config and audience with the defaults of fields added since they were saved; `null` for what this version cannot read. */
function readable(row: OfferRow) {
  if (!isKind(row.kind)) return null
  const config = OFFER_CONFIGS[row.kind].safeParse(row.config)
  const audience = offerAudience.safeParse(row.audience)
  if (!config.success || !audience.success) return null
  return { kind: row.kind, config: config.data as Record<string, unknown>, audience: audience.data }
}

function viewOf(row: OfferRow, stats: OfferStatsView, now: number): OfferView | null {
  const read = readable(row)
  if (!read) return null
  const { publicId, name, startsAt, endsAt, createdAt, updatedAt } = row
  return {
    publicId,
    name,
    startsAt,
    endsAt,
    createdAt,
    updatedAt,
    ...read,
    status: statusOf(row, now),
    stats,
  }
}

export async function loadOffer(ctx: OfferCtx, publicId: string): Promise<OfferRow> {
  const [row] = await ctx.platform.db
    .select()
    .from(offers)
    .where(and(eq(offers.publicId, publicId), eq(offers.channelId, ctx.channel.id)))
  if (!row) throw new OfferError("NOT_FOUND", "sales tool not found")
  return row
}

/** Newest first; the 200 latest of the channel. */
export async function listOffers(ctx: OfferCtx, kind?: OfferKind): Promise<OfferView[]> {
  const { db } = ctx.platform
  const rows = await db
    .select()
    .from(offers)
    .where(and(eq(offers.channelId, ctx.channel.id), kind && eq(offers.kind, kind)))
    .orderBy(desc(offers.createdAt), desc(offers.id))
    .limit(200)
  const stats = await statsOf(
    db,
    rows.map((row) => row.id),
    ctx.now,
  )
  return rows.flatMap((row) => viewOf(row, stats.get(row.id) ?? NO_STATS, ctx.now) ?? [])
}

export async function getOffer(ctx: OfferCtx, publicId: string): Promise<OfferView> {
  const row = await loadOffer(ctx, publicId)
  const stats = await statsOf(ctx.platform.db, [row.id], ctx.now)
  const view = viewOf(row, stats.get(row.id) ?? NO_STATS, ctx.now)
  if (!view) throw new OfferError("INVALID_STATE", "this version cannot read the sales tool")
  return view
}

const shopView = (row: OfferRow) => {
  const read = readable(row)
  return read && { id: row.publicId, startsAt: row.startsAt, endsAt: row.endsAt, ...read }
}
type Shown = NonNullable<ReturnType<typeof shopView>>
export type ShopOffer = Shown & { products: { id: string; slug: string }[] }

type ShopCtx = Pick<OfferCtx, "platform" | "channel" | "lang">

/** Adds the addresses of the products they show; the shop asks their pages for the rest. */
async function withProducts(ctx: ShopCtx, shown: Shown[]): Promise<ShopOffer[]> {
  const wanted = shown.map(({ kind, config }) => offerProducts(kind, config))
  const rows = await inChunks([...new Set(wanted.flat())], (ids) =>
    ctx.platform.db
      .select({ id: catalogIndex.productPublicId, slug: catalogIndex.slug })
      .from(catalogIndex)
      .where(
        and(
          eq(catalogIndex.channelId, ctx.channel.id),
          eq(catalogIndex.lang, ctx.lang),
          eq(catalogIndex.groupFirst, true),
          inArray(catalogIndex.productPublicId, ids),
        ),
      ),
  )
  const slugs = new Map(rows.map(({ id, slug }) => [id, slug]))
  return shown.map((offer, index) => ({
    ...offer,
    products: (wanted[index] ?? []).flatMap((id) => {
      const slug = slugs.get(id)
      return slug ? [{ id, slug }] : []
    }),
  }))
}

const SOON_MS = 10 * 60_000

/** What the shop may show now or within ten minutes, so an answer kept that long misses no start. */
export async function listShopOffers(ctx: ShopCtx, now: number): Promise<ShopOffer[]> {
  const rows = await ctx.platform.db
    .select()
    .from(offers)
    .where(
      and(
        eq(offers.channelId, ctx.channel.id),
        eq(offers.state, "active"),
        inArray(offers.kind, OFFER_KINDS),
        or(isNull(offers.startsAt), lte(offers.startsAt, now + SOON_MS)),
        or(isNull(offers.endsAt), gt(offers.endsAt, now)),
      ),
    )
    .orderBy(desc(offers.createdAt), desc(offers.id))
    .limit(100)
  return withProducts(
    ctx,
    rows.flatMap((row) => shopView(row) ?? []),
  )
}

/** One by its id, live or not, for the preview in the admin. */
export async function findShopOffer(ctx: ShopCtx, publicId: string): Promise<ShopOffer | null> {
  const [row] = await ctx.platform.db
    .select()
    .from(offers)
    .where(and(eq(offers.publicId, publicId), eq(offers.channelId, ctx.channel.id)))
  const shown = row && shopView(row)
  return shown ? ((await withProducts(ctx, [shown]))[0] ?? null) : null
}
