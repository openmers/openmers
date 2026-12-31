import {
  channels,
  giftCards,
  markets,
  priceLists,
  prices,
  products,
  productTranslations,
  productVariants,
} from "@openmers/db"
import { and, asc, eq, type SQL, sql } from "drizzle-orm"
import { ChannelError } from "../channels"
import { convertAmount, dailyRates, digitsOf, rateBetween } from "../pricing"
import type { Found, ItemsInput } from "./collect"
import { collectionItems } from "./items/collections"
import { offerItems } from "./items/offers"
import { paymentItems } from "./items/payments"
import { promotionItems } from "./items/promotions"
import { leastOrderItem, settingItems } from "./items/settings"
import { shippingItems } from "./items/shipping"
import type { CurrencyChangeCtx, CurrencyChangePlan } from "./types"

/** How many of the variants without a price are named. */
const MISSING_NAMED = 100

export type ListRef = {
  id: number
  publicId: string
  name: string
  currency: string
  includesTax: boolean
}
export type LoadedPlan = {
  plan: CurrencyChangePlan
  found: Found[]
  source: ListRef | null
  target: ListRef | null
  row: typeof channels.$inferSelect
}

/** A found amount stays an amount: 1 at the least, unless it was free. */
export function changeBy(rate: number, from: string, to: string) {
  const digits = { from: digitsOf(from), to: digitsOf(to) }
  return (amount: number) =>
    amount === 0 ? 0 : Math.max(1, convertAmount(amount, Math.round(rate * 1e9), digits))
}

async function removalOf(
  { platform: { db }, now }: CurrencyChangeCtx,
  id: number,
  currency: string,
): Promise<CurrencyChangePlan["removal"]> {
  const [open, cards, credits] = await Promise.all([
    db
      .select({ name: markets.name })
      .from(markets)
      .where(
        and(eq(markets.channelId, id), eq(markets.currency, currency), eq(markets.enabled, true)),
      )
      .orderBy(asc(markets.position)),
    db
      .select({ n: sql<number>`count(*)` })
      .from(giftCards)
      .where(
        and(
          eq(giftCards.channelId, id),
          eq(giftCards.currency, currency),
          eq(giftCards.status, "active"),
          sql`(${giftCards.expiresAt} IS NULL OR ${giftCards.expiresAt} > ${now})`,
        ),
      ),
    db.all<{ n: number }>(sql`SELECT count(*) AS n FROM (SELECT 1 FROM "store_credit_entries"
      WHERE "channel_id" = ${id} AND "currency" = ${currency}
      GROUP BY "customer_id" HAVING sum("amount") > 0)`),
  ])
  return {
    markets: open.map((market) => market.name),
    giftCards: Number(cards[0]?.n ?? 0),
    storeCredits: Number(credits[0]?.n ?? 0),
  }
}

/** On sale and priced today, but without a price in the new currency. */
async function missingPrices(
  { platform: { db }, channel }: CurrencyChangeCtx,
  source: ListRef | null,
  target: ListRef | null,
): Promise<CurrencyChangePlan["missing"]> {
  if (!source) return { count: 0, items: [] }
  const pricedIn = (list: ListRef): SQL => sql`EXISTS (SELECT 1 FROM ${prices}
    WHERE ${prices.priceListId} = ${list.id} AND ${prices.variantId} = ${productVariants.id})`
  const where = and(
    eq(products.status, "active"),
    sql`${products.deletedAt} IS NULL AND ${productVariants.deletedAt} IS NULL`,
    sql`${products.id} IN (SELECT "product_id" FROM "product_channels" WHERE "channel_id" = ${channel.id})`,
    pricedIn(source),
    target ? sql`NOT ${pricedIn(target)}` : undefined,
  )
  const [[total], items] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)` })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(where),
    db
      .select({
        productId: products.publicId,
        name: sql<string>`coalesce((SELECT ${productTranslations.name} FROM ${productTranslations}
          WHERE ${productTranslations.productId} = ${products.id}
          ORDER BY ${productTranslations.lang} = ${channel.defaultLang} DESC,
            ${productTranslations.channelId} IS NULL DESC LIMIT 1), ${productVariants.sku})`,
        sku: productVariants.sku,
      })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(where)
      .orderBy(asc(products.id), asc(productVariants.id))
      .limit(MISSING_NAMED),
  ])
  return { count: Number(total?.n ?? 0), items }
}

/** What changing the channel's default currency would do; writes nothing. */
export async function loadPlan(
  ctx: CurrencyChangeCtx,
  input: { currency: string; rate?: number },
): Promise<LoadedPlan> {
  const { db } = ctx.platform
  const [row] = await db.select().from(channels).where(eq(channels.id, ctx.channel.id))
  if (!row) throw new ChannelError("INVALID_CHANNEL", "channel not found")
  const { defaultCurrency: from } = row
  const to = input.currency
  if (from === to) {
    throw new ChannelError("INVALID_CHANNEL", `${to} is the default currency already`)
  }
  const daily = input.rate ? null : await dailyRates(ctx.platform)
  const rate = input.rate ?? rateBetween(daily, from, to)
  const lists = await db
    .select()
    .from(priceLists)
    .where(eq(priceLists.channelId, row.id))
    .orderBy(asc(priceLists.name))
  const base = (currency: string) =>
    lists.find((list) => list.type === "base" && list.currency === currency) ?? null
  const source = base(from)
  const target = base(to)
  const items: ItemsInput = {
    db,
    channel: row,
    from,
    to,
    change: rate ? changeBy(rate, from, to) : null,
    now: ctx.now,
  }
  const [found, missing, removal] = await Promise.all([
    Promise.all(
      [
        shippingItems,
        paymentItems,
        promotionItems,
        offerItems,
        settingItems,
        collectionItems,
        leastOrderItem,
      ].map((load) => load(items)),
    ).then((parts) => parts.flat()),
    missingPrices(ctx, source, target),
    removalOf(ctx, row.id, from),
  ])
  const plan: CurrencyChangePlan = {
    from,
    to,
    rate,
    rateDay: rate && daily ? daily.day : null,
    needsRate: missing.count > 0 || found.some(({ item }) => !item.typed),
    version: row.settingsVersion,
    priceList: target && {
      id: target.publicId,
      name: target.name,
      follows: target.followRule !== null,
    },
    missing,
    items: found.map(({ item }) => item),
    otherLists: lists
      .filter((list) => list.type !== "base" && list.currency === from && list.status === "active")
      .map((list) => list.name),
    removal,
  }
  return { plan, found, source, target, row }
}

export const planCurrencyChange = async (
  ctx: CurrencyChangeCtx,
  input: { currency: string; rate?: number },
): Promise<CurrencyChangePlan> => (await loadPlan(ctx, input)).plan
