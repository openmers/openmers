import {
  channels,
  products,
  productTranslations,
  productVariants,
  backInStockSubscriptions as subs,
} from "@openmers/db"
import { and, count, desc, eq, isNotNull, isNull, lt, or, type SQL, sql } from "drizzle-orm"
import type { Platform } from "../../platform"
import { assertBackInStockEnabled, BackInStockError } from "./subscribe"

export type BackInStockDemand = {
  variantId: string
  productId: string
  sku: string
  /** Name in the channel's default language; the SKU when the product has no translation. */
  name: string
  /** Active (confirmed, not yet notified) subscriptions. */
  waiting: number
}

export type BackInStockDemandPage = {
  items: BackInStockDemand[]
  nextCursor: string | null
}

type DemandCursor = [waiting: number, variantId: number]

// base64url over UTF-8 with web APIs only (Workers and Node), same shape as the orders cursor
function encodeCursor(c: DemandCursor): string {
  return btoa(JSON.stringify(c)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
}

function decodeCursor(value: string): DemandCursor {
  try {
    const parsed: unknown = JSON.parse(atob(value.replaceAll("-", "+").replaceAll("_", "/")))
    if (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      parsed.every((n) => Number.isSafeInteger(n)) &&
      (parsed[0] as number) >= 0 &&
      (parsed[1] as number) > 0
    ) {
      return parsed as DemandCursor
    }
  } catch {}
  throw new BackInStockError("INVALID_INPUT", "invalid cursor")
}

/**
 * Variants with the most customers waiting in one channel, highest first, keyset on
 * (waiting desc, variantId desc). No addresses leave here.
 */
export async function listBackInStockDemand(
  platform: Pick<Platform, "db">,
  input: {
    channelId: number
    limit: number
    /** Opaque cursor from the previous page's `nextCursor`. */
    cursor?: string
    /** Admin `products` record policy; variants of products outside it are left out. */
    scoped?: SQL
  },
): Promise<BackInStockDemandPage> {
  await assertBackInStockEnabled(platform.db)
  const waiting = count(subs.id)
  const t = productTranslations
  // Default language first, then a channel override before the global row; any language as fallback.
  const name = sql<string>`coalesce((SELECT ${t.name} FROM ${t} WHERE ${t.productId} = ${products.id}
    AND (${t.channelId} IS NULL OR ${t.channelId} = ${input.channelId})
    ORDER BY ${t.lang} = (SELECT ${channels.defaultLang} FROM ${channels} WHERE ${channels.id} = ${input.channelId}) DESC,
    ${t.channelId} IS NULL, ${t.lang} LIMIT 1), ${productVariants.sku})`
  const cursor = input.cursor ? decodeCursor(input.cursor) : undefined
  const base = platform.db
    .select({
      variantPk: subs.variantId,
      variantId: productVariants.publicId,
      productId: products.publicId,
      sku: productVariants.sku,
      name,
      waiting,
    })
    .from(subs)
    .innerJoin(productVariants, eq(productVariants.id, subs.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(
      and(
        eq(subs.channelId, input.channelId),
        isNull(subs.notifiedAt),
        isNotNull(subs.confirmedAt),
        input.scoped,
      ),
    )
    .groupBy(subs.variantId)
  const rows = await (cursor
    ? base.having(
        or(lt(waiting, cursor[0]), and(eq(waiting, cursor[0]), lt(subs.variantId, cursor[1]))),
      )
    : base
  )
    .orderBy(desc(waiting), desc(subs.variantId))
    .limit(input.limit + 1)
  const page = rows.slice(0, input.limit)
  const last = page[page.length - 1]
  const nextCursor =
    rows.length > input.limit && last ? encodeCursor([last.waiting, last.variantPk]) : null
  return { items: page.map(({ variantPk: _variantPk, ...item }) => item), nextCursor }
}
