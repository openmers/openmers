import { OFFER_CONFIGS, type OfferConfig, type OfferKind } from "@openmers/contract"
import { offers } from "@openmers/db"
import { and, eq, inArray, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { type GiftRule, giftKey } from "../cart"

/** A gift as a sales tool names it, by public ids. */
type Wanted = Pick<GiftRule, "basis" | "at" | "per"> & {
  product: string
  variant?: string
  products?: string[]
  collections?: string[]
  except?: string[]
}

const GIFTS: { [K in OfferKind]?: (config: OfferConfig<K>) => Wanted[] } = {
  gift: ({ product, variant, basis, at, products, collections }) => [
    { product, variant, basis, at, per: "all", products, collections },
  ],
  cart: ({ basis, tiers }) =>
    tiers.flatMap(({ reward, product, at }) =>
      reward === "gift" ? [{ product, basis, at, per: "all" }] : [],
    ),
  bundle: ({ mode, tiers, products, collections, hiddenProducts }) =>
    mode === "set"
      ? []
      : tiers.map(({ gift, quantity }) => ({
          product: gift,
          basis: "quantity",
          at: quantity,
          per: mode === "mix" ? "all" : "product",
          products,
          collections,
          except: hiddenProducts,
        })),
}

/** Public id → row id. For a product, its first variant that is sold. */
async function idsOf(platform: Pick<Platform, "batch">, wanted: Wanted[]) {
  const json = (ids: (string | undefined)[]) => JSON.stringify([...new Set(ids.filter(Boolean))])
  const among = (list: string) => sql`"public_id" IN (SELECT "value" FROM json_each(${list}))`
  const [firsts = [], variants = [], products = [], collections = []] = await platform.batch([
    sqlStatement(sql`SELECT p."public_id", (SELECT v."id" FROM "product_variants" v
        WHERE v."product_id" = p."id" AND v."deleted_at" IS NULL ORDER BY v."id" LIMIT 1) AS "id"
      FROM "products" p WHERE p.${among(json(wanted.map(({ product }) => product)))}`),
    sqlStatement(sql`SELECT "public_id", "id" FROM "product_variants"
      WHERE "deleted_at" IS NULL AND ${among(json(wanted.map(({ variant }) => variant)))}`),
    sqlStatement(sql`SELECT "public_id", "id" FROM "products"
      WHERE ${among(json(wanted.flatMap((w) => [...(w.products ?? []), ...(w.except ?? [])])))}`),
    sqlStatement(sql`SELECT "public_id", "id" FROM "collections"
      WHERE ${among(json(wanted.flatMap((w) => w.collections ?? [])))}`),
  ])
  const byId = (rows: readonly Record<string, unknown>[]) =>
    new Map(rows.map((row) => [String(row.public_id), Number(row.id)]))
  return {
    firsts: byId(firsts),
    variants: byId(variants),
    products: byId(products),
    collections: byId(collections),
  }
}

/** What the live sales tools of every channel give away. */
export async function loadGiftRules(
  platform: Pick<Platform, "db" | "batch">,
): Promise<Map<number, GiftRule[]>> {
  const kinds = Object.keys(GIFTS) as OfferKind[]
  const rows = await platform.db
    .select()
    .from(offers)
    .where(and(eq(offers.state, "active"), inArray(offers.kind, kinds)))
  const wanted = rows.flatMap((row) => {
    const kind = row.kind as OfferKind
    const config = OFFER_CONFIGS[kind].safeParse(row.config)
    const read = GIFTS[kind] as (config: unknown) => Wanted[]
    if (!config.success) return []
    return read(config.data).flatMap((gift, index) =>
      gift.product || gift.variant ? [{ row, gift, source: `${row.publicId}:${index}` }] : [],
    )
  })
  const rules = new Map<number, GiftRule[]>()
  if (wanted.length === 0) return rules
  const ids = await idsOf(
    platform,
    wanted.map(({ gift }) => gift),
  )
  for (const { row, gift, source } of wanted) {
    const variantId = gift.variant ? ids.variants.get(gift.variant) : ids.firsts.get(gift.product)
    if (!variantId) continue
    // a list whose records are all gone stays a list: it holds nothing, not everything
    const list = (from: Map<string, number>, of: string[] = []) =>
      of.length > 0 ? of.flatMap((id) => from.get(id) ?? []) : undefined
    const { basis, at, per } = gift
    const rule: GiftRule = {
      lineKey: await giftKey(source),
      variantId,
      basis,
      at,
      per,
      productIds: list(ids.products, gift.products),
      collectionIds: list(ids.collections, gift.collections),
      exceptProductIds: list(ids.products, gift.except),
      startsAt: row.startsAt,
      endsAt: row.endsAt,
    }
    rules.set(row.channelId, [...(rules.get(row.channelId) ?? []), rule])
  }
  return rules
}
