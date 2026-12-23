import type { OrderSetPart } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { optionSuffixSql } from "./optionSuffixSql"

/** One component of a set: the stock row it leaves from and the units of it in one set. */
export type SetPart = Omit<OrderSetPart, "locationId"> & { tracked: boolean }

/** What a line needs from stock; the shape cart, shipping and checkout lines share. */
export type StockNeedLine = {
  variantId: number
  quantity: number
  trackInventory?: boolean
  baseVariantId?: number | null
  unitFactor?: number
  /** Present on a set: its components are taken instead of the variant itself. */
  parts?: readonly SetPart[] | null
}

/**
 * Units per stock row, summed over the lines: a pack takes `quantity × unitFactor` of its base
 * variant, a set takes its components. Untracked lines and components need nothing.
 */
export function stockNeeds(lines: readonly StockNeedLine[]): Map<number, number> {
  const need = new Map<number, number>()
  const add = (id: number, units: number) => need.set(id, (need.get(id) ?? 0) + units)
  for (const line of lines) {
    if (line.trackInventory === false) continue
    if (!line.parts) {
      add(line.baseVariantId ?? line.variantId, line.quantity * (line.unitFactor ?? 1))
      continue
    }
    for (const part of line.parts) {
      if (part.tracked) add(part.variantId, line.quantity * part.units)
    }
  }
  return need
}

/** Name of the variant aliased `b`, as on cart and order lines. */
const partName = (lang: string | SQL) => sql`coalesce((SELECT t."name" FROM "product_translations" t
    WHERE t."product_id" = b."product_id" AND t."channel_id" IS NULL
    ORDER BY t."lang" = ${lang} DESC, t."id" LIMIT 1) || ${optionSuffixSql(lang, sql`b."id"`)}, b."sku")`

/** `SetPart[]` of a variant as JSON, `[]` when it is not a set. */
export function setPartsJsonSql(variantId: SQL, lang: string | SQL): SQL {
  return sql`(SELECT json_group_array(json_object('sku', b."sku", 'name', ${partName(lang)},
      'quantity', x."quantity", 'variantId', coalesce(b."base_variant_id", b."id"),
      'units', x."quantity" * b."unit_factor",
      'tracked', json(CASE WHEN b."track_inventory" THEN 'true' ELSE 'false' END)))
    FROM (SELECT * FROM "variant_components" WHERE "variant_id" = ${variantId}
      ORDER BY "position") x
    JOIN "product_variants" b ON b."id" = x."component_id")`
}

/** A set with a deleted component cannot be sold. */
export function brokenSetSql(variantId: SQL): SQL {
  return sql`EXISTS (SELECT 1 FROM "variant_components" x JOIN "product_variants" b
    ON b."id" = x."component_id" WHERE x."variant_id" = ${variantId} AND b."deleted_at" IS NOT NULL)`
}

/**
 * Units a stock row may be sold below zero: 0 unless its variant allows backorders, then down to
 * the variant's floor in each warehouse, or without end when it has none.
 */
export function backorderRoomSql(variantId: SQL): SQL {
  return sql`coalesce((SELECT -coalesce(k."backorder_floor", -1000000000) FROM "product_variants" k
    WHERE k."id" = ${variantId} AND k."allow_backorder" = 1), 0)`
}

/**
 * The variant's sellable (`on_hand − reserved − safety`) over the warehouses the channel sells
 * from: linked through `channel_stock_locations` and active. Same rows as the storefront bucket.
 * With `backorder`, what may still be sold after that is included.
 */
export function channelAvailableSql(
  variantId: number | SQL,
  channelId: number | SQL,
  backorder = false,
): SQL {
  const room = backorder ? sql` + ${backorderRoomSql(sql`${variantId}`)}` : sql``
  return sql`(SELECT coalesce(sum(s."on_hand" - s."reserved" - s."safety")${room}, 0)
    FROM "stock_levels" s
    JOIN "channel_stock_locations" c ON c."location_id" = s."location_id" AND c."channel_id" = ${channelId}
    JOIN "stock_locations" l ON l."id" = s."location_id" AND l."active" = 1
    WHERE s."variant_id" = ${variantId})`
}

/**
 * Sets the scarcest component allows in the channel; `NULL` when the variant is not a set. With
 * `backorder`, a component sold on backorder does not hold the set back.
 */
export function setSellableSql(variantId: SQL, channelId: number | SQL, backorder = false): SQL {
  const stockId = sql`coalesce(b."base_variant_id", b."id")`
  const available = channelAvailableSql(stockId, channelId, backorder)
  return sql`(SELECT min(CASE WHEN b."deleted_at" IS NOT NULL THEN 0
      WHEN NOT b."track_inventory" THEN 999999
      ELSE CAST(${available} / (x."quantity" * b."unit_factor") AS INTEGER) END)
    FROM "variant_components" x JOIN "product_variants" b ON b."id" = x."component_id"
    WHERE x."variant_id" = ${variantId})`
}

/**
 * Every live variant sold from the stock rows `match` picks, with the units one piece takes: the
 * variant itself, packs on it and sets that contain it. Columns: `id`, `product_id`, `stock_id`, `units`.
 */
export function soldFromSql(match: (stockId: SQL) => SQL): SQL {
  return sql`(SELECT v."id", v."product_id", coalesce(v."base_variant_id", v."id") AS "stock_id",
        v."unit_factor" AS "units"
      FROM "product_variants" v
      WHERE v."deleted_at" IS NULL AND (${match(sql`v."id"`)} OR ${match(sql`v."base_variant_id"`)})
    UNION ALL SELECT v."id", v."product_id", coalesce(b."base_variant_id", b."id"),
        x."quantity" * b."unit_factor"
      FROM "variant_components" x JOIN "product_variants" b ON b."id" = x."component_id"
      JOIN "product_variants" v ON v."id" = x."variant_id"
      WHERE v."deleted_at" IS NULL AND (${match(sql`b."id"`)} OR ${match(sql`b."base_variant_id"`)}))`
}

/**
 * Stock rows behind an order line aliased `l`: a set has one per component, frozen at the sale, any
 * other line has one; a line no single warehouse could cover has one per warehouse. Add `join` after the line's table; `units` is for the whole ordered quantity.
 */
export const lineStock = {
  join: sql`LEFT JOIN json_each(coalesce(l."stock_sources", l."set_parts")) sp`,
  variantId: sql`coalesce(json_extract(sp."value", '$.variantId'),
    (SELECT "base_variant_id" FROM "product_variants" WHERE "id" = l."variant_id"), l."variant_id")`,
  locationId: sql`(CASE WHEN sp."value" IS NULL THEN l."location_id"
    ELSE json_extract(sp."value", '$.locationId') END)`,
  units: sql`coalesce(json_extract(sp."value", '$.units')
    * CASE WHEN l."stock_sources" IS NULL THEN l."quantity" ELSE 1 END, l."stock_units")`,
}
