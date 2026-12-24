import { orderEvents, orders, payments } from "@openmers/db"
import { sql } from "drizzle-orm"
import {
  type AtomicStatement,
  guardedInsertStatement,
  type Platform,
  sqlStatement,
} from "../../../platform"
import { enqueueWebhookStatements } from "../../apps"
import { newPublicId } from "../../ids"
import { buildCounterStatement, DEFAULT_ORDER_NUMBER, numberPeriod } from "../../orders"
import { enqueueStatement } from "../../outbox"
import { derivePaymentState } from "../../payments/state/derivePaymentState"
import { buildLateUsageStatements } from "../../promotions"
import { CHECKOUT_OPTIONS_KEY, type CheckoutOptions, readCheckoutOptions } from "../../settings"
import { linkedLowStockConfig } from "../../stock"
import { CheckoutError, OPEN_RESERVATION_STATUSES } from "../types"
import { refuseCreditShortfall } from "./checkPayment"
import { LATE_RESERVATION_STATUSES, lateStock } from "./lateSettlement"
import { orderCompanyTermsDays, orderPaymentDueAt } from "./orderCompanyTerms"
import { orderChildStatements } from "./orderStatements"
import type { SettleCtx, SettleInput } from "./settle"
import { orderLegalRecord, parseSnapshot, type SettleSnapshot } from "./snapshot"
import * as storeCredit from "./storeCredit"

type Reservation = {
  id: number
  status: string
  snapshot: SettleSnapshot
  channelId: number
  timeZone: string
  cartId: number
  methodId: number
  numbering: Pick<CheckoutOptions, "orderPrefix" | "orderSuffix" | "orderYearly">
}
export async function readState(p: Pick<Platform, "batch">, publicId: string) {
  const [res = [], ord = []] = await p.batch([
    sqlStatement(sql`SELECT "id", "status", "snapshot", "channel_id", "cart_id", "payment_method_id",
      (SELECT "timezone" FROM "channels" WHERE "id" = "channel_id") AS "timezone",
      (SELECT "value" FROM "settings" WHERE "scope" = 'channel' AND "scope_id" = "channel_id"
        AND "key" = ${CHECKOUT_OPTIONS_KEY}) AS "options"
      FROM "checkout_reservations" WHERE "public_id" = ${publicId}`),
    sqlStatement(sql`SELECT o."public_id", o."number", o."stock_exception" FROM "orders" o
      JOIN "checkout_reservations" r ON r."id" = o."reservation_id" WHERE r."public_id" = ${publicId}`),
  ])
  const [r, o] = [res[0], ord[0]]
  const reservation: Reservation | null = r
    ? {
        id: Number(r.id),
        status: String(r.status),
        snapshot: parseSnapshot(r.snapshot),
        channelId: Number(r.channel_id),
        timeZone: String(r.timezone ?? "UTC"),
        cartId: Number(r.cart_id),
        methodId: Number(r.payment_method_id),
        numbering: readCheckoutOptions(r.options ? JSON.parse(String(r.options)) : undefined),
      }
    : null
  const order = o
    ? {
        orderPublicId: String(o.public_id),
        number: String(o.number),
        stockException: !!o.stock_exception,
      }
    : null
  return { reservation, order }
}

export async function buildSettlement(
  ctx: SettleCtx,
  res: Reservation,
  input: SettleInput,
): Promise<AtomicStatement[]> {
  const { now } = ctx
  const snap = res.snapshot
  const late = !(OPEN_RESERVATION_STATUSES as readonly string[]).includes(res.status)
  if (late && !(LATE_RESERVATION_STATUSES as readonly string[]).includes(res.status)) {
    throw new CheckoutError("CONFLICT", "settled reservation without an order")
  }
  const customerId = input.customerId ?? snap.customerId
  if (customerId === null) throw new CheckoutError("INVALID_INPUT", "reservation has no customer")
  if (!(await storeCredit.creditAvailable(ctx, snap))) {
    if (input.payment)
      await refuseCreditShortfall(ctx, input.reservationPublicId, res, input.payment)
    throw new CheckoutError("CONFLICT", "insufficient store credit balance")
  }
  const due = storeCredit.dueAfterCredit(snap)
  const statuses = sql.join(
    (late ? LATE_RESERVATION_STATUSES : OPEN_RESERVATION_STATUSES).map((s) => sql`${s}`),
    sql`, `,
  )
  const token = crypto.randomUUID()
  const orderPublicId = newPublicId("ord_")
  const R = res.id
  const fresh = sql`EXISTS (SELECT 1 FROM "checkout_reservations" WHERE "id" = ${R}
      AND "status" IN (${statuses}))
    AND NOT EXISTS (SELECT 1 FROM "orders" WHERE "reservation_id" = ${R})
    AND ${storeCredit.creditBalanceGuard(snap)}`
  const won = sql`EXISTS (SELECT 1 FROM "orders" WHERE "reservation_id" = ${R}
    AND "settlement_token" = ${token})`
  const orderId = sql`(SELECT "id" FROM "orders" WHERE "public_id" = ${orderPublicId})`
  const format = input.numberFormat ?? {
    ...DEFAULT_ORDER_NUMBER,
    prefix: res.numbering.orderPrefix,
    suffix: res.numbering.orderSuffix,
    period: res.numbering.orderYearly ? ("year" as const) : ("none" as const),
  }
  const counter = buildCounterStatement({
    channelId: res.channelId,
    period: numberPeriod(now, format, res.timeZone),
    now,
    when: fresh,
    format,
  })
  const lowStock = late
    ? await linkedLowStockConfig(
        ctx.platform.db,
        res.channelId,
        now,
        snap.allocation.map((line) => line.locationId),
      )
    : undefined
  const stock = late
    ? lateStock(snap.allocation, orderId, won, now, lowStock)
    : { stockException: false as const, statements: [] }
  const usage = late
    ? buildLateUsageStatements({
        results: snap.promotions,
        reservationId: R,
        orderId,
        customerId,
        when: won,
        now,
      })
    : null
  // Captured payment is never refused: an over-limit re-recorded coupon is flagged for review.
  const placedData = usage
    ? sql`CASE WHEN ${usage.exceeded}
        THEN ${JSON.stringify({ late, promotionLimitExceeded: true })} ELSE ${JSON.stringify({ late })} END`
    : { late }
  const lang =
    input.lang ??
    snap.lang ??
    sql`(SELECT "default_lang" FROM "channels" WHERE "id" = ${res.channelId})`
  const pay = input.payment
  const insert = guardedInsertStatement(
    orders,
    {
      publicId: orderPublicId,
      number: counter.number,
      channelId: res.channelId,
      customerId,
      companyId: snap.companyId,
      paymentTermsDays: orderCompanyTermsDays(snap.companyId),
      paymentDueAt: orderPaymentDueAt(snap.companyId, res.methodId, now),
      reservationId: R,
      source: sql`(SELECT "source" FROM "checkout_reservations" WHERE "id" = ${R})`,
      settlementToken: token,
      currency: snap.currency,
      subtotalNet: snap.totals.net - snap.shipping.net,
      taxTotal: snap.totals.tax,
      totalGross: due,
      discountTotal: snap.totals.discount + storeCredit.creditAmount(snap),
      shippingTotal: snap.shipping.gross,
      paymentFee: snap.shipping.paymentFee ?? 0,
      tip: snap.totals.tip ?? 0,
      shippingAddress: snap.addresses.shipping ?? undefined,
      billingAddress: snap.addresses.billing ?? undefined,
      shippingRegion: (snap.addresses.shipping?.region as string | undefined) ?? null,
      paymentStatus: derivePaymentState(
        due,
        pay ? [{ state: pay.state, amount: pay.amount, refunded: 0 }] : [],
      ),
      lang,
      legalSnapshot: orderLegalRecord(snap),
      customFields: snap.appFields.length > 0 ? { checkout: snap.appFields } : undefined,
      stockException: stock.stockException,
      hasPersonalization: snap.lines.some((l) => l.personalized),
      placedAt: now,
      updatedAt: now,
    },
    fresh,
  )
  return [
    counter.statement,
    { ...insert, sql: `${insert.sql} on conflict ("reservation_id") do nothing` },
    ...orderChildStatements(snap, orderId, won, lang, now),
    ...storeCredit.creditStatements(snap, orderId, counter.number, won, res.channelId, now),
    ...(pay
      ? [
          guardedInsertStatement(
            payments,
            {
              publicId: newPublicId("pay_"),
              orderId,
              paymentMethodId: pay.methodId ?? res.methodId,
              amount: pay.amount,
              currency: pay.currency,
              state: pay.state,
              providerReference: pay.reference,
              statementDescriptor: pay.statementDescriptor ?? null,
              createdAt: now,
              updatedAt: now,
            },
            won,
          ),
        ]
      : []),
    ...stock.statements,
    sqlStatement(sql`UPDATE "promotion_usage" SET "order_id" = ${orderId}
      WHERE "reservation_id" = ${R} AND "order_id" IS NULL AND ${won}`),
    sqlStatement(sql`UPDATE "carts" SET "status" = 'closed', "version" = "version" + 1,
      "updated_at" = ${now} WHERE "id" = ${res.cartId} AND ${won}`),
    guardedInsertStatement(
      orderEvents,
      { orderId, kind: "placed", toState: "placed", data: placedData, createdAt: now },
      won,
    ),
    // After the event so `exceeded` reads the counters before they move.
    ...(usage?.statements ?? []),
    enqueueStatement(
      ctx.platform.db,
      {
        kind: "event",
        event: "order.placed",
        payload: {
          order: orderPublicId,
          reservation: input.reservationPublicId,
          late,
          channel: res.channelId,
        },
      },
      now,
      won,
    ),
    ...(await enqueueWebhookStatements(ctx.platform, {
      topic: "order.placed",
      payload: { order: orderPublicId, reservation: input.reservationPublicId, late },
      now,
      when: won,
    })),
    sqlStatement(sql`UPDATE "checkout_reservations" SET "status" = 'settled', "updated_at" = ${now}
      WHERE "id" = ${R} AND "status" IN (${statuses}) AND ${won}`),
  ]
}
