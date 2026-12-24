import {
  carts,
  channels,
  giftCards,
  orders,
  priceLists,
  prices,
  shippingMethodChannels,
} from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import type { Db } from "../../../platform"
import { ChannelError } from "../types"
import type { ChannelPatch } from "./updateChannel"

type Guard = { inUse: SQL; message: string }

/**
 * Conditions that make a currency patch unsafe. Shipping fees and thresholds are stored as minor
 * units of the default currency, so the default may not change once the channel has commerce
 * data; a currency may not leave `currencies` while rows in it exist. An unchanged list always passes.
 */
function currencyGuards(id: number, patch: ChannelPatch): Guard[] {
  const guards: Guard[] = []
  const { defaultCurrency, currencies } = patch
  if (defaultCurrency !== undefined) {
    const used = [orders, carts, giftCards, priceLists, shippingMethodChannels].map(
      (t) => sql`EXISTS (SELECT 1 FROM ${t} WHERE ${t.channelId} = ${id})`,
    )
    guards.push({
      inUse: sql`(${channels.defaultCurrency} <> ${defaultCurrency} AND (${sql.join(used, sql` OR `)}))`,
      message:
        "default currency cannot change once the channel has orders, carts, gift cards, price lists or shipping methods",
    })
  }
  if (currencies !== undefined) {
    const kept = currencies.length
      ? sql`(${sql.join(
          currencies.map((c) => sql`${c}`),
          sql`, `,
        )})`
      : sql`('')`
    const used = [orders, carts, giftCards].map(
      (t) =>
        sql`EXISTS (SELECT 1 FROM ${t} WHERE ${t.channelId} = ${id} AND ${t.currency} NOT IN ${kept})`,
    )
    used.push(
      sql`EXISTS (SELECT 1 FROM ${prices} JOIN ${priceLists} ON ${priceLists.id} = ${prices.priceListId} WHERE ${priceLists.channelId} = ${id} AND ${prices.currency} NOT IN ${kept})`,
    )
    guards.push({
      inUse: sql`(${channels.currencies} <> ${JSON.stringify(currencies)} AND (${sql.join(used, sql` OR `)}))`,
      message:
        "a currency cannot be removed while orders, carts, gift cards or prices in it exist on the channel",
    })
  }
  return guards
}

/** WHERE condition for the update: true only when no guard trips (undefined when the patch has no currency fields). */
export function currencyGuardCondition(id: number, patch: ChannelPatch): SQL | undefined {
  const guards = currencyGuards(id, patch)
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
): Promise<void> {
  for (const guard of currencyGuards(id, patch)) {
    const rows = await db
      .select({ hit: sql<number>`1` })
      .from(channels)
      .where(sql`${channels.id} = ${id} AND ${guard.inUse}`)
      .limit(1)
    if (rows.length) throw new ChannelError("IN_USE", guard.message)
  }
}
