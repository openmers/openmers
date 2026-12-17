import { markets } from "@openmers/db"
import { and, asc, eq, ne } from "drizzle-orm"
import { insertWithPublicId } from "../ids"
import { pricedVariantCounts } from "./pricedVariants"
import {
  MarketError,
  type MarketInput,
  type MarketPatch,
  type MarketsCtx,
  type MarketView,
} from "./types"

function validate(ctx: MarketsCtx, input: MarketPatch): void {
  const channel = ctx.channel
  if (input.currency !== undefined && !channel.currencies.includes(input.currency)) {
    throw new MarketError("MARKET_INVALID", "currency is not supported by this channel")
  }
  if (input.lang !== undefined && !channel.langs.includes(input.lang)) {
    throw new MarketError("MARKET_INVALID", "lang is not supported by this channel")
  }
  if (input.name !== undefined && !input.name.trim()) {
    throw new MarketError("MARKET_INVALID", "name is required")
  }
}

function view(row: typeof markets.$inferSelect, pricedVariantCount: number): MarketView {
  return {
    id: row.publicId,
    name: row.name,
    currency: row.currency,
    lang: row.lang,
    enabled: row.enabled,
    position: row.position,
    pricedVariantCount,
  }
}

async function viewOne(ctx: MarketsCtx, row: typeof markets.$inferSelect): Promise<MarketView> {
  const counts = await pricedVariantCounts(ctx)
  return view(row, counts.get(row.currency) ?? 0)
}

function isUnique(error: unknown): boolean {
  return error instanceof Error && /UNIQUE constraint failed/i.test(error.message)
}

export async function listMarkets(ctx: MarketsCtx): Promise<MarketView[]> {
  const rows = await ctx.platform.db
    .select()
    .from(markets)
    .where(eq(markets.channelId, ctx.channel.id))
    .orderBy(asc(markets.position), asc(markets.id))
  const counts = await pricedVariantCounts(ctx)
  return rows.map((row) => view(row, counts.get(row.currency) ?? 0))
}

export async function createMarket(ctx: MarketsCtx, input: MarketInput): Promise<MarketView> {
  validate(ctx, input)
  const name = input.name.trim()
  const existing = await ctx.platform.db
    .select({ id: markets.id })
    .from(markets)
    .where(and(eq(markets.channelId, ctx.channel.id), eq(markets.name, name)))
    .limit(1)
  if (existing[0]) throw new MarketError("MARKET_CONFLICT", "a market with this name exists")
  let publicId = ""
  try {
    publicId = await insertWithPublicId(
      ctx.platform,
      (generated) => [
        ctx.platform.db
          .insert(markets)
          .values({
            publicId: generated,
            channelId: ctx.channel.id,
            name,
            currency: input.currency,
            lang: input.lang,
            enabled: input.enabled ?? true,
            position: input.position ?? 0,
            createdAt: ctx.now,
            updatedAt: ctx.now,
          })
          .toSQL(),
      ],
      { prefix: "mkt_" },
    )
  } catch (error) {
    if (isUnique(error)) throw new MarketError("MARKET_CONFLICT", "a market with this name exists")
    throw error
  }
  const row = (
    await ctx.platform.db.select().from(markets).where(eq(markets.publicId, publicId)).limit(1)
  )[0]
  return viewOne(ctx, row!)
}

async function find(ctx: MarketsCtx, id: string): Promise<typeof markets.$inferSelect> {
  const row = (
    await ctx.platform.db
      .select()
      .from(markets)
      .where(and(eq(markets.channelId, ctx.channel.id), eq(markets.publicId, id)))
      .limit(1)
  )[0]
  if (!row) throw new MarketError("MARKET_NOT_FOUND", "market not found")
  return row
}

export async function updateMarket(
  ctx: MarketsCtx,
  id: string,
  patch: MarketPatch,
): Promise<MarketView> {
  const current = await find(ctx, id)
  validate(ctx, patch)
  const name = patch.name?.trim() ?? current.name
  if (name !== current.name) {
    const clash = (
      await ctx.platform.db
        .select({ id: markets.id })
        .from(markets)
        .where(
          and(
            eq(markets.channelId, ctx.channel.id),
            eq(markets.name, name),
            ne(markets.id, current.id),
          ),
        )
        .limit(1)
    )[0]
    if (clash) throw new MarketError("MARKET_CONFLICT", "a market with this name exists")
  }
  try {
    await ctx.platform.db
      .update(markets)
      .set({
        name,
        currency: patch.currency ?? current.currency,
        lang: patch.lang ?? current.lang,
        enabled: patch.enabled ?? current.enabled,
        position: patch.position ?? current.position,
        updatedAt: ctx.now,
      })
      .where(eq(markets.id, current.id))
  } catch (error) {
    if (isUnique(error)) throw new MarketError("MARKET_CONFLICT", "a market with this name exists")
    throw error
  }
  return viewOne(ctx, await find(ctx, id))
}

export async function deleteMarket(ctx: MarketsCtx, id: string): Promise<void> {
  const current = await find(ctx, id)
  await ctx.platform.db.delete(markets).where(eq(markets.id, current.id))
}
