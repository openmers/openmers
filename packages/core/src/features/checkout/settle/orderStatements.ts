import {
  orderAdjustments,
  orderLines,
  orderNotes,
  orderShippingLines,
  orderTaxLines,
} from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { roundLine } from "../../../lib/money"
import { optionSuffixSql } from "../../../lib/optionSuffixSql"
import { splitOrNull, takeUnits } from "../../../lib/stockSources"
import { type AtomicStatement, guardedInsertStatement } from "../../../platform"
import { newPublicId } from "../../ids"
import type { SettleSnapshot } from "./snapshot"

const variant = (id: number, col: string) =>
  sql`(SELECT ${sql.identifier(col)} FROM "product_variants" WHERE "id" = ${id})`

/**
 * Order lines, discount, tax and shipping lines from the reservation snapshot (05-sepet §5), each
 * bound to `won` (this call holds the settlement token). Name and SKU are copied from the catalog
 * here because the snapshot does not carry them.
 */
export function orderChildStatements(
  snap: SettleSnapshot,
  orderId: SQL,
  won: SQL,
  lang: string | SQL,
  now: number,
): AtomicStatement[] {
  const out: AtomicStatement[] = []
  if (snap.customerNote) {
    // Customer-authored note: `visibility = 'customer'` marks it as written by the buyer.
    out.push(
      guardedInsertStatement(
        orderNotes,
        {
          orderId,
          body: snap.customerNote,
          visibility: "customer",
          pinned: false,
          authorId: 0,
          authorName: "Customer",
          createdAt: now,
        },
        won,
      ),
    )
  }
  const lineIds = new Map<string, SQL>()
  // the allocation is keyed by stock row: a pack's is its base variant's, a set has one per part;
  // lines sharing a stock row take their units from it one after the other
  const pool = snap.allocation.map(({ quantity, ...at }) => ({ ...at, units: quantity }))
  for (const l of snap.lines) {
    const publicId = newPublicId("itm_")
    const lineId = sql`(SELECT "id" FROM "order_lines" WHERE "public_id" = ${publicId})`
    lineIds.set(l.key, lineId)
    const name = l.customName
      ? sql`${l.customName}`
      : sql`coalesce((SELECT t."name" FROM "product_translations" t
      WHERE t."product_id" = ${variant(l.variantId, "product_id")} AND t."channel_id" IS NULL
      ORDER BY t."lang" = ${lang} DESC, t."id" LIMIT 1) || ${optionSuffixSql(lang, l.variantId)},
      ${variant(l.variantId, "sku")})`
    const needs = l.parts
      ? l.parts.map((p) => ({ id: p.variantId, units: p.tracked ? l.quantity * p.units : 0 }))
      : [{ id: l.baseVariantId ?? l.variantId, units: l.quantity * (l.unitFactor ?? 1) }]
    const sources = needs.flatMap(({ id, units }) => takeUnits(pool, id, units))
    const locationOf = (id: number) =>
      [...sources, ...snap.allocation].find((a) => a.variantId === id)?.locationId ?? null
    const parts = l.parts?.map(({ tracked, ...part }) => ({
      ...part,
      locationId: tracked ? locationOf(part.variantId) : null,
    }))
    out.push(
      guardedInsertStatement(
        orderLines,
        {
          publicId,
          orderId,
          variantId: l.variantId,
          name,
          // the hidden variant behind a free item has a code nobody should read
          sku: l.customName ? "" : variant(l.variantId, "sku"),
          unitPriceNet: roundLine(l.net / l.quantity),
          unitPriceGross: roundLine(l.gross / l.quantity),
          baseUnitPrice: l.baseUnitPrice,
          surcharge: l.surcharge,
          unitCost: sql`(SELECT "cost" FROM "product_variants"
            WHERE "id" = ${l.variantId} AND "cost_currency" = ${snap.currency})`,
          quantity: l.quantity,
          // the factor the allocation reserved with, so releases and commits match it
          stockUnits:
            l.unitFactor === undefined
              ? sql`${l.quantity} * ${variant(l.variantId, "unit_factor")}`
              : l.quantity * l.unitFactor,
          locationId: parts
            ? (parts.find((part) => part.locationId !== null)?.locationId ?? null)
            : locationOf(l.baseVariantId ?? l.variantId),
          setParts: parts,
          stockSources: splitOrNull(sources) ?? undefined,
          personalization: l.personalization ?? undefined,
          fulfillmentType: variant(l.variantId, "fulfillment_type"),
          giftCard: variant(l.variantId, "gift_card"),
        },
        won,
      ),
    )
    if (l.taxRateIds.length > 0 || l.rateBp !== undefined) {
      const ids = sql.join(
        l.taxRateIds.map((id) => sql`${id}`),
        sql`, `,
      )
      out.push(
        guardedInsertStatement(
          orderTaxLines,
          {
            orderId,
            orderLineId: lineId,
            // external quotes carry their own rate; internal lines sum their tax rate ids
            rateBp:
              l.rateBp ??
              sql`coalesce((SELECT sum("rate_bp") FROM "tax_rates" WHERE "id" IN (${ids})), 0)`,
            amount: l.tax,
            taxCategory: sql`(SELECT "code" FROM "tax_categories" WHERE "id" = ${l.taxCategoryId})`,
          },
          won,
        ),
      )
    }
  }
  for (const a of snap.adjustments) {
    if (a.amount <= 0) continue
    const promo = (col: string) =>
      sql`(SELECT ${sql.identifier(col)} FROM "promotions" WHERE "id" = ${a.promotionId})`
    out.push(
      guardedInsertStatement(
        orderAdjustments,
        {
          orderId,
          orderLineId: a.target === "line" ? (lineIds.get(a.lineKey) ?? null) : null,
          source:
            a.promotionId === null
              ? "manual"
              : sql`CASE WHEN ${promo("coupon_code")} IS NULL AND NOT ${promo("unique_codes")} THEN 'promotion' ELSE 'coupon' END`,
          promotionId: a.promotionId,
          amount: a.amount,
          target: a.target,
          description: a.promotionId === null ? (a.name ?? null) : promo("name"),
        },
        won,
      ),
    )
  }
  const ship = snap.shipping
  if (ship.needsShipping && ship.methodId !== null) {
    out.push(
      guardedInsertStatement(
        orderShippingLines,
        {
          orderId,
          shippingMethodId: ship.methodId,
          methodName: sql`coalesce(${ship.methodName ?? null}, (SELECT "name" FROM "shipping_methods"
            WHERE "id" = ${ship.methodId}), '')`,
          amount: ship.amount,
        },
        won,
      ),
    )
  }
  if (ship.tax > 0) {
    // older snapshots carry no rate; recovering it from rounded amounts can be a few points off
    const rateBp = ship.rateBp ?? (ship.net > 0 ? roundLine((ship.tax * 10_000) / ship.net) : 0)
    out.push(
      guardedInsertStatement(
        orderTaxLines,
        { orderId, orderLineId: null, rateBp, amount: ship.tax },
        won,
      ),
    )
  }
  return out
}
