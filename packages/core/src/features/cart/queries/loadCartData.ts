import { sql } from "drizzle-orm"
import { optionSuffixSql } from "../../../lib/optionSuffixSql"
import {
  backorderRoomSql,
  brokenSetSql,
  type SetPart,
  setPartsJsonSql,
} from "../../../lib/setParts"
import { type BatchRows, chunked, type Platform, sqlStatement } from "../../../platform"
import { type CompiledPromotion, collectRequirements } from "../../promotions"
import { readShippingOptions, SHIPPING_OPTIONS_KEY } from "../../shipping/options"
import type { PersonalizationValue } from "../personalization/schema"
import {
  type CartApproval,
  type CartData,
  type CartDraft,
  type CartLineData,
  type CartRow,
  type CartTip,
  UNTAXED,
} from "./cartData"

type P = Pick<Platform, "db" | "batch">

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))
const json = <T>(v: unknown, fallback: T | null = null): T | null => {
  if (typeof v !== "string") return fallback
  try {
    return JSON.parse(v) as T
  } catch {
    return fallback
  }
}

function mapCart(r: Record<string, unknown>): CartRow {
  return {
    id: Number(r.id),
    publicId: String(r.public_id),
    channelId: Number(r.channel_id),
    customerId: num(r.customer_id),
    companyId: num(r.company_id),
    status: String(r.status),
    currency: String(r.currency),
    shippingAddress: json(r.shipping_address),
    billingAddress: json(r.billing_address),
    shippingMethodId: num(r.shipping_method_id),
    couponCodes: json<string[]>(r.coupon_codes) ?? [],
    email: r.email === null ? null : String(r.email),
    version: Number(r.version),
    draft: json<CartDraft>(r.draft),
    tip: json<CartTip>(r.tip),
    approval: json<CartApproval>(r.approval),
  }
}

function mapLine(r: Record<string, unknown>): CartLineData {
  return {
    id: Number(r.id),
    variantId: Number(r.variant_id),
    variantPublicId: String(r.variant_public_id),
    name: String(r.custom_name ?? r.name),
    sku: String(r.sku),
    productId: Number(r.product_id),
    collectionIds: json<number[]>(r.collection_ids) ?? [],
    collections: json<string[]>(r.collection_public_ids) ?? [],
    quantity: Number(r.quantity),
    minOrderQty: num(r.min_order_qty),
    orderMultiple: num(r.order_multiple),
    lineKey: String(r.line_key),
    personalization: json<PersonalizationValue>(r.personalization),
    customFields: json(r.custom_fields),
    productPersonalization: json(r.pp),
    variantPersonalization: json(r.vp),
    taxCategoryId: Number(r.gift_card) === 1 ? UNTAXED : Number(r.tax_category_id),
    physical: r.fulfillment_type === "physical",
    trackInventory: Number(r.track_inventory) === 1,
    baseVariantId: num(r.base_variant_id),
    unitFactor: Number(r.unit_factor) || 1,
    parts: r.set_parts === "[]" ? null : json<SetPart[]>(r.set_parts),
    weight: num(r.weight),
    length: num(r.length),
    width: num(r.width),
    height: num(r.height),
    // an item that is not in the catalog hangs on a hidden variant
    sellable: Number(r.sellable) === 1 || r.custom_name != null,
    customPrice: num(r.custom_price),
    customName: r.custom_name == null ? null : String(r.custom_name),
  }
}

/**
 * Cart data in at most two rounds (05-sepet §2): 1) cart + lines (with variant/product fields),
 * 2) price candidates, sellable stock in the channel's locations and promotion `requires` queries
 * in one `batch`. Tax and shipping tables live in memory (registries). `null` if no cart.
 *
 * `getPricesQuery` is not reused: raw `batch` rows are keyed by column name and its two
 * `public_id` columns would collide.
 *
 * Line `name`/`sku` use the same resolution as order creation (`orderChildStatements`): the
 * request-language translation, otherwise the lowest translation id, then the variant SKU.
 */
export async function loadCartData(
  p: P,
  input: { cartPublicId: string; lang: string; promotions?: readonly CompiledPromotion[] },
): Promise<CartData | null> {
  const { lang } = input
  const [cartRows = [], lineRows = [], channelRows = []] = await p.batch([
    sqlStatement(sql`SELECT * FROM "carts" WHERE "public_id" = ${input.cartPublicId}`),
    sqlStatement(sql`SELECT l.*, v."public_id" AS variant_public_id, v."product_id",
        v."tax_category_id", v."gift_card", v."fulfillment_type", v."track_inventory", v."base_variant_id",
        v."unit_factor", v."weight", v."length",
        v."width", v."height", v."min_order_qty", v."order_multiple",
        v."personalization" AS vp,
        p."personalization" AS pp,
        coalesce((SELECT t."name" FROM "product_translations" t
          WHERE t."product_id" = v."product_id" AND t."channel_id" IS NULL
          ORDER BY t."lang" = ${lang} DESC, t."id" LIMIT 1) || ${optionSuffixSql(lang)},
          v."sku") AS name,
        v."sku", ${setPartsJsonSql(sql`v."id"`, lang)} AS set_parts,
        coalesce((SELECT json_group_array(cv."collection_id") FROM "collection_variants" cv
          JOIN "collections" c ON c."id" = cv."collection_id"
          WHERE cv."variant_id" = v."id" AND c."deleted_at" IS NULL), '[]') AS collection_ids,
        coalesce((SELECT json_group_array(c."public_id") FROM "collection_variants" cv
          JOIN "collections" c ON c."id" = cv."collection_id"
          WHERE cv."variant_id" = v."id" AND c."deleted_at" IS NULL), '[]') AS collection_public_ids,
        (v."deleted_at" IS NULL AND p."deleted_at" IS NULL AND p."status" = 'active'
          AND EXISTS (SELECT 1 FROM "product_channels" pc
            WHERE pc."product_id" = p."id" AND pc."channel_id" = k."channel_id")
          AND EXISTS (SELECT 1 FROM "variant_channels" vc
            WHERE vc."variant_id" = v."id" AND vc."channel_id" = k."channel_id")
          AND NOT ${brokenSetSql(sql`v."id"`)}) AS sellable
      FROM "cart_lines" l JOIN "product_variants" v ON v."id" = l."variant_id"
      JOIN "products" p ON p."id" = v."product_id"
      JOIN "carts" k ON k."id" = l."cart_id"
      WHERE k."public_id" = ${input.cartPublicId}
      ORDER BY l."id"`),
    sqlStatement(sql`SELECT "min_order_amounts", "default_shipping_zone_id", "default_currency",
        (SELECT s."value" FROM "settings" s WHERE s."scope" = 'channel' AND s."scope_id" = "channels"."id"
          AND s."key" = ${SHIPPING_OPTIONS_KEY}) AS shipping_options FROM "channels"
      WHERE "id" = (SELECT "channel_id" FROM "carts" WHERE "public_id" = ${input.cartPublicId})`),
  ])
  const first = cartRows[0]
  if (!first) return null
  const cart = mapCart(first)
  const lines = lineRows.map(mapLine)
  const minOrderAmounts = json<Record<string, number>>(channelRows[0]?.min_order_amounts, null)
  const defaultShippingZoneId = num(channelRows[0]?.default_shipping_zone_id)
  const defaultCurrency = channelRows[0] ? String(channelRows[0].default_currency) : undefined
  const shippingOptions = readShippingOptions(json(channelRows[0]?.shipping_options))
  const country = String(cart.shippingAddress?.country ?? "")
  const nearFirst = shippingOptions.sameCountryFirst
    ? sql`l."country_code" IS NOT ${country}, c."priority"`
    : sql`c."priority"`
  const requirements = collectRequirements(p, input.promotions ?? [], {
    customerId: cart.customerId,
    email: cart.email,
    cartId: cart.id,
    couponCodes: cart.couponCodes,
  })
  if (lines.length === 0 && requirements.queries.length === 0) {
    return {
      cart,
      lines,
      prices: [],
      stock: [],
      promoData: {},
      minOrderAmounts,
      defaultShippingZoneId,
      shippingOptions,
      defaultCurrency,
    }
  }

  // Base variants and set components too: that is where the stock is (pickup eligibility reads it).
  const variantIds = [
    ...new Set(
      lines.flatMap((l) => [
        l.variantId,
        l.baseVariantId ?? l.variantId,
        ...(l.parts ?? []).map((part) => part.variantId),
      ]),
    ),
  ]
  const chunks = chunked(variantIds)
  const idList = (chunk: number[]) =>
    sql.join(
      chunk.map((id) => sql`${id}`),
      sql`, `,
    )
  // One price/stock statement per chunk, all in the same `batch()`: the two-round budget holds even
  // when a cart has more variants than D1's per-statement parameter limit.
  const priceQueries = chunks.map((chunk) =>
    sqlStatement(sql`SELECT pr."variant_id", l."public_id" AS price_list, l."type", l."priority",
        l."starts_at", l."ends_at", l."status", l."includes_tax", pr."min_qty", pr."amount",
        pr."compare_at_amount", pr."currency"
      FROM "prices" pr JOIN "price_lists" l ON l."id" = pr."price_list_id"
      WHERE l."channel_id" = ${cart.channelId} AND pr."currency" = ${cart.currency}
        AND pr."variant_id" IN (${idList(chunk)})`),
  )
  const stockQueries = chunks.map((chunk) =>
    sqlStatement(sql`SELECT s."variant_id", s."location_id",
        s."on_hand" - s."reserved" - s."safety" AS sellable, c."priority",
        ${backorderRoomSql(sql`s."variant_id"`)} AS backorder,
        (SELECT json_group_array(o."channel_id") FROM "channel_stock_locations" o
          WHERE o."location_id" = s."location_id") AS channels
      FROM "stock_levels" s JOIN "channel_stock_locations" c
        ON c."location_id" = s."location_id" AND c."channel_id" = ${cart.channelId}
      JOIN "stock_locations" l ON l."id" = s."location_id" AND l."active" = 1
      WHERE s."variant_id" IN (${idList(chunk)}) ORDER BY ${nearFirst}, s."location_id"`),
  )
  const batchRows = await p.batch([...priceQueries, ...stockQueries, ...requirements.queries])
  const priceRows = batchRows.slice(0, priceQueries.length).flat()
  const stockRows = batchRows
    .slice(priceQueries.length, priceQueries.length + stockQueries.length)
    .flat()
  const reqRows = batchRows.slice(priceQueries.length + stockQueries.length)
  return {
    cart,
    lines,
    prices: priceRows.map((r) => ({
      variantId: Number(r.variant_id),
      priceList: String(r.price_list),
      type: r.type as CartData["prices"][number]["type"],
      priority: Number(r.priority),
      startsAt: num(r.starts_at),
      endsAt: num(r.ends_at),
      status: r.status as "active" | "expired",
      includesTax: Number(r.includes_tax) === 1,
      minQty: Number(r.min_qty),
      amount: Number(r.amount),
      compareAtAmount: num(r.compare_at_amount),
      currency: String(r.currency),
    })),
    stock: stockRows.map((r) => ({
      variantId: Number(r.variant_id),
      locationId: Number(r.location_id),
      sellable: Number(r.sellable) + Number(r.backorder),
      backorder: Number(r.backorder),
      priority: Number(r.priority),
      channels: json<number[]>(r.channels, []) ?? [],
    })),
    promoData: requirements.read(reqRows as BatchRows[]),
    minOrderAmounts,
    defaultShippingZoneId,
    shippingOptions,
    defaultCurrency,
  }
}
