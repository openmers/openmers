import { orderEvents, orderLines, orderTaxLines } from "@openmers/db"
import { sql } from "drizzle-orm"
import { splitOrNull } from "../../../lib/stockSources"
import {
  type AtomicStatement,
  affected,
  guardedInsertStatement,
  sqlStatement,
} from "../../../platform"
import { auditStatement } from "../../audit"
import type { CompiledScope } from "../../auth"
import { auditActorOf } from "../../customers/account/auditActor"
import { newPublicId } from "../../ids"
import { enqueueStatement } from "../../outbox"
// direct file import: the payments index re-exports the webhook (index-to-index cycle)
import { paymentStatusSql } from "../../payments/state/derivePaymentState"
import { linkedLowStockConfig } from "../../stock"
import { fulfillmentStatusSql } from "../derived/refreshDerivedState"
import type { OrderAdminCtx } from "../transitions/transitionOrder"
import { OrderError } from "../types"
import { loadAmendmentFacts } from "./amendmentFacts"
import { planAmendment, stockGuard, stockStatements } from "./amendmentPlan"
import { buildAmendment } from "./buildAmendment"
import { loadAmendmentInput } from "./loadAmendmentInput"
import type { AmendmentEdit, AmendmentPreview } from "./types"

export type ApplyAmendmentInput = {
  orderPublicId: string
  /** `orders.updated_at` returned by the preview; a stale value is a conflict. */
  expectedVersion: number
  edits: readonly AmendmentEdit[]
  /** Admin record-level policy; absent means unrestricted. */
  scope?: CompiledScope
}

export type ApplyAmendmentResult = {
  /** `false` when this request was already applied (same `requestId`). */
  applied: boolean
  /** New `orders.updated_at` after a write, or the current one on an idempotent replay. */
  version: number
  preview: AmendmentPreview
}

const lineIdOf = (publicId: string) =>
  sql`(SELECT "id" FROM "order_lines" WHERE "public_id" = ${publicId})`

/**
 * Applies an amendment (07-siparis §4) in one `atomic()`: lines, their tax lines, the reserved stock,
 * the order totals, one `orders:amend` audit row and one `amended` order event.
 *
 * The audit row is written first, bound to `orders.updated_at = expectedVersion` and to enough stock;
 * every other statement follows it, so a concurrent change or short stock writes nothing and reports a
 * conflict. The same `requestId` is idempotent (`applied: false`, no second row). Line-level blockers
 * come from `buildAmendment`, the rest from `planAmendment`. Shipping is kept as charged.
 */
export async function applyAmendment(
  ctx: OrderAdminCtx,
  input: ApplyAmendmentInput,
): Promise<ApplyAmendmentResult> {
  const loaded = await loadAmendmentInput(ctx.platform, {
    orderPublicId: input.orderPublicId,
    channelId: ctx.channelId,
    now: ctx.now,
    edits: input.edits,
    scope: input.scope,
  })
  if (!loaded) throw new OrderError("NOT_FOUND", "order not found")
  const preview = buildAmendment(loaded)

  const facts = await loadAmendmentFacts(ctx.platform, {
    orderPublicId: input.orderPublicId,
    channelId: ctx.channelId,
    requestId: ctx.requestId,
    addIds: input.edits.flatMap((edit) => (edit.kind === "add" ? [edit.variantId] : [])),
  })
  if (!facts) throw new OrderError("NOT_FOUND", "order not found")
  const { orderId, version } = facts

  if (facts.replayed) return { applied: false, version, preview }
  if (version !== input.expectedVersion) {
    throw new OrderError("CONFLICT", "order changed; reload the preview and retry")
  }
  if (preview.blockers.length > 0) {
    throw new OrderError(
      "CONFLICT",
      `amendment blocked: ${preview.blockers.map((blocker) => blocker.code).join(", ")}`,
    )
  }
  const plan = planAmendment(facts, preview)
  const reserved = plan.reserve.map((line) => line.locationId)
  const lowStock = await linkedLowStockConfig(ctx.platform.db, ctx.channelId, ctx.now, reserved)

  const won = sql`EXISTS (SELECT 1 FROM "orders" WHERE "id" = ${orderId}
      AND "updated_at" = ${version})
    AND NOT EXISTS (SELECT 1 FROM "audit_log"
      WHERE "request_id" = ${ctx.requestId} AND "action" = 'orders:amend'
        AND "entity_public_id" = ${input.orderPublicId})
    AND ${stockGuard(plan, facts)}`
  const auditPublicId = newPublicId("aud_")
  // the audit row is written first under every guard; the rest only follows it
  const applied = sql`EXISTS (SELECT 1 FROM "audit_log" WHERE "public_id" = ${auditPublicId})`
  const statements: AtomicStatement[] = [
    auditStatement(
      ctx.platform.db,
      {
        publicId: auditPublicId,
        actor: auditActorOf(ctx.actor),
        action: "orders:amend",
        entityType: "order",
        entityPublicId: input.orderPublicId,
        channelId: ctx.channelId,
        before: preview.totals.before,
        after: { totals: preview.totals.after, edits: input.edits },
        requestId: ctx.requestId,
      },
      ctx.now,
      won,
    ),
    ...stockStatements(plan, facts, ctx.now, applied, lowStock),
  ]
  const unitFactors = new Map(loaded.lines.map((line) => [line.lineId, line.unitFactor]))
  const added = [...plan.added]

  for (const line of preview.lines) {
    if (line.change === "unchanged" || !line.after) {
      if (line.change === "removed" && line.lineId) {
        statements.push(
          sqlStatement(sql`DELETE FROM "order_tax_lines"
            WHERE "order_line_id" = ${lineIdOf(line.lineId)} AND ${applied}`),
          sqlStatement(sql`DELETE FROM "order_lines"
            WHERE "public_id" = ${line.lineId} AND ${applied}`),
        )
      }
      continue
    }
    if (line.change === "added") {
      const variant = loaded.variants.find((item) => item.variantId === line.variantId)
      if (!variant) continue
      const publicId = newPublicId("itm_")
      const sources = added.shift() ?? []
      const ofVariant = (column: string) => sql`(SELECT ${sql.identifier(column)}
        FROM "product_variants" WHERE "public_id" = ${line.variantId})`
      statements.push(
        guardedInsertStatement(
          orderLines,
          {
            publicId,
            orderId,
            variantId: ofVariant("id"),
            name: line.name,
            sku: line.sku ?? "",
            unitPriceNet: line.after.unitPriceNet,
            unitPriceGross: line.after.unitPriceGross,
            baseUnitPrice: line.after.unitPriceGross,
            surcharge: 0,
            unitCost: sql`(SELECT v."cost" FROM "product_variants" v WHERE v."public_id" = ${line.variantId}
              AND v."cost_currency" = (SELECT "currency" FROM "orders" WHERE "id" = ${orderId}))`,
            quantity: line.after.quantity,
            stockUnits: sql`${line.after.quantity} * ${ofVariant("unit_factor")}`,
            locationId: sources[0]?.locationId ?? null,
            stockSources: splitOrNull(sources) ?? undefined,
            fulfillmentType: ofVariant("fulfillment_type"),
            giftCard: ofVariant("gift_card"),
          },
          applied,
        ),
      )
      if (line.afterAmount && (line.afterAmount.tax > 0 || variant.taxRateBp > 0)) {
        statements.push(
          guardedInsertStatement(
            orderTaxLines,
            {
              orderId,
              orderLineId: lineIdOf(publicId),
              rateBp: variant.taxRateBp,
              amount: line.afterAmount.tax,
              taxCategory: sql`(SELECT tc."code" FROM "tax_categories" tc
                JOIN "product_variants" v ON v."tax_category_id" = tc."id"
                WHERE v."public_id" = ${line.variantId})`,
            },
            applied,
          ),
        )
      }
      continue
    }
    if (!line.lineId) continue
    const unitFactor = unitFactors.get(line.lineId) ?? 1
    const sources = plan.changed.get(line.lineId)
    const split = sources ? splitOrNull(sources) : null
    statements.push(
      sqlStatement(sql`UPDATE "order_lines"
        SET "quantity" = ${line.after.quantity},
          "stock_units" = ${line.after.quantity * unitFactor},
          "location_id" = coalesce(${sources?.[0]?.locationId ?? null}, "location_id"),
          "stock_sources" = ${split ? JSON.stringify(split) : null}
        WHERE "public_id" = ${line.lineId} AND ${applied}`),
    )
    const taxDelta = (line.afterAmount?.tax ?? 0) - (line.beforeAmount?.tax ?? 0)
    if (taxDelta !== 0) {
      statements.push(
        sqlStatement(sql`UPDATE "order_tax_lines" SET "amount" = "amount" + ${taxDelta}
          WHERE "order_line_id" = ${lineIdOf(line.lineId)} AND ${applied}`),
      )
    }
  }

  const { before, after } = preview.totals
  statements.push(
    guardedInsertStatement(
      orderEvents,
      {
        orderId,
        kind: "amended",
        actor: { type: ctx.actor.type, id: ctx.actor.id },
        data: { edits: input.edits, totals: preview.totals },
        createdAt: ctx.now,
      },
      applied,
    ),
    // reports rebuild the placed day: an already booked `order.placed` holds the old lines
    enqueueStatement(
      ctx.platform.db,
      { kind: "event", event: "order.amended", payload: { order: input.orderPublicId } },
      ctx.now,
      applied,
    ),
    sqlStatement(sql`UPDATE "orders"
      SET "subtotal_net" = "subtotal_net" + ${after.net - before.net},
        "tax_total" = "tax_total" + ${after.tax - before.tax},
        "total_gross" = "total_gross" + ${after.gross - before.gross},
        "updated_at" = ${ctx.now}
      WHERE "id" = ${orderId} AND ${applied}`),
    // cached statuses follow the new total and line set
    sqlStatement(sql`UPDATE "orders" SET "payment_status" = ${paymentStatusSql(orderId)},
        "fulfillment_status" = ${fulfillmentStatusSql(orderId)}
      WHERE "id" = ${orderId} AND ${applied}`),
  )

  if (affected(await ctx.platform.atomic(statements), 0))
    return { applied: true, version: ctx.now, preview }

  const [replay = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT 1 FROM "audit_log"
      WHERE "request_id" = ${ctx.requestId} AND "action" = 'orders:amend'
        AND "entity_public_id" = ${input.orderPublicId} LIMIT 1`),
  ])
  if (replay.length > 0) return { applied: false, version, preview }
  throw new OrderError("CONFLICT", "order or stock changed; reload the preview and retry")
}
