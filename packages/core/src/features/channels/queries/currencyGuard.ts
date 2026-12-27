import {
  carts,
  channels,
  giftCards,
  markets,
  orders,
  priceLists,
  shippingMethodChannels,
  storeCreditEntries,
} from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import type { Db } from "../../../platform"
import { ChannelError } from "../types"
import type { ChannelPatch } from "./updateChannel"

type Guard = { inUse: SQL; message: string }

/**
 * Conditions that make a currency patch unsafe. Shipping fees and thresholds are stored as minor
 * units of the default currency, so the default may not change here once the channel has commerce
 * data (`changeCurrency` converts them); a currency may not leave `currencies` while buyers can still
 * use it. An unchanged list always passes.
 */
function currencyGuards(id: number, patch: ChannelPatch, now: number): Guard[] {
  const guards: Guard[] = []
  const { defaultCurrency, currencies } = patch
  if (defaultCurrency !== undefined) {
    const used = [orders, carts, giftCards, priceLists, shippingMethodChannels].map(
      (t) => sql`EXISTS (SELECT 1 FROM ${t} WHERE ${t.channelId} = ${id})`,
    )
    guards.push({
      inUse: sql`(${channels.defaultCurrency} <> ${defaultCurrency} AND (${sql.join(used, sql` OR `)}))`,
      message:
        "default currency cannot change once the channel has orders, carts, gift cards, price lists or shipping methods; change it with channels.changeCurrency",
    })
  }
  if (currencies !== undefined) {
    const kept = currencies.length
      ? sql`(${sql.join(
          currencies.map((c) => sql`${c}`),
          sql`, `,
        )})`
      : sql`('')`
    // Orders keep their own currency and old prices do no harm; what buyers can still spend or pick does.
    const used = [
      sql`EXISTS (SELECT 1 FROM ${giftCards} WHERE ${giftCards.channelId} = ${id} AND ${giftCards.currency} NOT IN ${kept}
        AND ${giftCards.status} = 'active' AND (${giftCards.expiresAt} IS NULL OR ${giftCards.expiresAt} > ${now}))`,
      sql`EXISTS (SELECT 1 FROM ${storeCreditEntries} WHERE ${storeCreditEntries.channelId} = ${id} AND ${storeCreditEntries.currency} NOT IN ${kept}
        GROUP BY ${storeCreditEntries.customerId}, ${storeCreditEntries.currency} HAVING sum(${storeCreditEntries.amount}) > 0)`,
      sql`EXISTS (SELECT 1 FROM ${markets} WHERE ${markets.channelId} = ${id} AND ${markets.currency} NOT IN ${kept} AND ${markets.enabled} = 1)`,
    ]
    guards.push({
      inUse: sql`(${channels.currencies} <> ${JSON.stringify(currencies)} AND (${sql.join(used, sql` OR `)}))`,
      message:
        "a currency cannot be removed while a market sells in it or customers hold gift cards or store credit in it",
    })
  }
  return guards
}

/** WHERE condition for the update: true only when no guard trips (undefined when the patch has no currency fields). */
export function currencyGuardCondition(
  id: number,
  patch: ChannelPatch,
  now: number,
): SQL | undefined {
  const guards = currencyGuards(id, patch, now)
  return guards.length
    ? sql`NOT (${sql.join(
        guards.map((g) => g.inUse),
        sql` OR `,
      )})`
    : undefined
}

/** Throws `IN_USE` (409) with the first tripped guard's message; read before the atomic write. */
export async function assertCurrencyPatchAllowed(
  db: Db,
  id: number,
  patch: ChannelPatch,
  now: number,
): Promise<void> {
  for (const guard of currencyGuards(id, patch, now)) {
    const rows = await db
      .select({ hit: sql<number>`1` })
      .from(channels)
      .where(sql`${channels.id} = ${id} AND ${guard.inUse}`)
      .limit(1)
    if (rows.length) throw new ChannelError("IN_USE", guard.message)
  }
}
