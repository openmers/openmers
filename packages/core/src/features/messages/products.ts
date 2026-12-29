import type { ProductPick } from "@openmers/contract/messageBlocks"
import { type SQL, sql } from "drizzle-orm"
import { formatPrice } from "../../lib/money/formatPrice"
import { type Platform, sqlStatement } from "../../platform"
import { type CatalogCard, toCard } from "../catalogIndex"

type P = Pick<Platform, "batch" | "storage">

/** A product as a message shows it. */
export type ShownProduct = {
  name: string
  /** Path in the shop; it leads on to the page in the visitor's language. */
  path: string
  image: string | null
  price: string | null
  quantity?: number
}

export type ShopOf = { channelId: number; lang: string; defaultLang: string }

function shown(card: CatalogCard, lang: string, quantity?: number): ShownProduct {
  return {
    name: card.name,
    path: `/products/${encodeURIComponent(card.slug)}`,
    image: card.thumb?.url ?? null,
    price: card.priceMin === null ? null : formatPrice(card.priceMin, card.currency, lang),
    ...(quantity === undefined ? {} : { quantity }),
  }
}

/** Cards of the shop in the customer's language, linked by the slug of the shop's own one. */
async function cards(p: P, shop: ShopOf, from: SQL, order: SQL, limit: number) {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT ci."product_public_id", own."slug", ci."name", ci."sku", ci."thumb",
        ci."price_min", ci."price_max", ci."price_was", ci."currency", ci."stock_bucket",
        ci."lead_time_days", ci."variant_id" AS v${from}
      ORDER BY ${order} LIMIT ${limit}`),
  ])
  return rows
}

const INDEX = (shop: ShopOf) => sql`"catalog_index" ci
  JOIN "catalog_index" own ON own."channel_id" = ci."channel_id" AND own."variant_id" = ci."variant_id"
    AND own."lang" = ${shop.defaultLang}`
const SHOP = (shop: ShopOf) => sql`ci."channel_id" = ${shop.channelId} AND ci."lang" = ${shop.lang}`
/** What cannot be bought now is not advertised. */
const OFFERED = sql`ci."group_first" = 1 AND ci."price_min" IS NOT NULL AND ci."stock_bucket" <> 'out'`

/** The products a message shows, chosen when it is sent. */
export async function pickedProducts(
  p: P,
  shop: ShopOf,
  pick: ProductPick,
  count: number,
): Promise<ShownProduct[]> {
  const where = sql`WHERE ${SHOP(shop)} AND ${OFFERED}`
  const sales = sql`(ci."sales_rank" IS NULL), ci."sales_rank", ci."variant_id"`
  let from = sql`, 0 AS n FROM ${INDEX(shop)} ${where}`
  let order = pick.from === "newest" ? sql`ci."created_at" DESC, ci."variant_id" DESC` : sales
  if (pick.from === "collection") {
    from = sql`, 0 AS n FROM ${INDEX(shop)}
      JOIN "catalog_index_collections" d ON d."channel_id" = ci."channel_id" AND d."variant_id" = ci."variant_id"
      JOIN "collections" col ON col."id" = d."collection_id" ${where} AND col."public_id" = ${pick.collection}`
    order = sql`d."position", ci."variant_id"`
  }
  if (pick.from === "picked") {
    from = sql`, 0 AS n FROM ${INDEX(shop)}
      JOIN json_each(${JSON.stringify(pick.products)}) wanted ON wanted."value" = ci."product_public_id" ${where}`
    order = sql`wanted."key"`
  }
  return (await cards(p, shop, from, order, count)).map((row) =>
    shown(toCard(p.storage, row), shop.lang),
  )
}

/** What the message is about: the lines of the cart, or the product the customer looked at. */
export async function productsAbout(
  p: P,
  shop: ShopOf,
  trigger: string,
  about: string | null,
): Promise<ShownProduct[]> {
  if (about === null) return []
  if (trigger === "product_viewed")
    return pickedProducts(p, shop, { from: "picked", products: [about] }, 1)
  const lines = sql`, l."quantity" AS n FROM ${INDEX(shop)}
    JOIN "cart_lines" l ON l."variant_id" = ci."variant_id"
    JOIN "carts" c ON c."id" = l."cart_id" WHERE ${SHOP(shop)} AND c."public_id" = ${about}`
  return (await cards(p, shop, lines, sql`l."id"`, 10)).map((row) =>
    // the lowest price of the product need not be the one in the cart, so none is named
    ({ ...shown(toCard(p.storage, row), shop.lang, Number(row.n)), price: null }),
  )
}
