import { sql } from "drizzle-orm"
import { cashOnDelivery } from "./handlers/cashOnDelivery"
import { payByInvoice } from "./handlers/payByInvoice"

// Paid orders ship; a cash-on-delivery order or one paid later by invoice ships while `awaiting`.
// Reads the row aliased `"orders"`, so it fits the read query and the write guard alike.
export const fulfillablePaymentSql = sql`("orders"."payment_status" IN ('paid', 'partially_refunded')
  OR ("orders"."payment_status" = 'awaiting' AND EXISTS (SELECT 1 FROM "checkout_reservations" r
    JOIN "payment_methods" m ON m."id" = r."payment_method_id"
    WHERE r."id" = "orders"."reservation_id" AND m."handler_code" IN (${cashOnDelivery.code}, ${payByInvoice.code}))))`
