import { orders } from "@openmers/db"
import { sql } from "drizzle-orm"
import { parseJsonOr } from "../../../lib/json"
import { personalizationLabels, personalizationLabelsSql } from "../../../lib/personalization"
import { trackingUrl } from "../../../lib/tracking"
import { type Platform, sqlStatement } from "../../../platform"
import { allowAllScope, type CompiledScope, withScope } from "../../auth"
import { type OrderInfoLine, orderInfoOf } from "../info/orderInfo"
import { contentsOf, type OrderLineContent } from "./contents"
import { jsonRecord } from "./jsonRecord"
import { returnableQuantitySql, shippableQuantitySql } from "./returnableSql"

/** Units of a line one warehouse sends; only listed when no single warehouse covered the line. */
export type OrderLineWarehouse = { name: string; sku: string; units: number }

export type OrderLineView = {
  publicId: string
  name: string
  sku: string | null
  quantity: number
  /** Delivered minus quantities on non-rejected returns; the shop form's max. */
  returnableQuantity: number
  warehouses: OrderLineWarehouse[]
  /** Units the admin can still put on a shipment. */
  shippableQuantity: number
  unitPriceNet: number
  unitPriceGross: number
  personalization: Record<string, unknown> | null
  /** Field key → what the product calls the field. */
  labels: Record<string, string>
  /** What a set was made of when it was sold; empty for an ordinary line. */
  contents: OrderLineContent[]
}

export type OrderPaymentView = {
  publicId: string
  amount: number
  currency: string
  state: string
  refunded: number
}

/** Customer-visible shipment summary; internal ids stay out. */
export type OrderFulfillmentView = {
  state: string
  carrier: string | null
  trackingNumber: string | null
  trackingUrl: string | null
  deliveredAt: number | null
}

export type OrderView = {
  publicId: string
  number: string
  state: string
  paymentStatus: string
  fulfillmentStatus: string
  currency: string
  subtotalNet: number
  taxTotal: number
  totalGross: number
  discountTotal: number
  shippingTotal: number
  /** The part of `shippingTotal` charged for the payment method. */
  paymentFee: number
  tip: number
  stockException: boolean
  hasPersonalization: boolean
  placedAt: number
  /** Admin labels; sorted alphabetically. */
  tags: string[]
  /** Company the order belongs to; absent on callers that build a partial view. */
  company?: { publicId: string; name: string } | null
  /** Snapshotted company payment terms in days; `null` when the order has no fixed terms. */
  paymentTermsDays: number | null
  /** Set for an order that is paid later; epoch ms. */
  paymentDueAt?: number | null
  /** Order language; documents fall back to `en`. */
  lang: string
  /** Address snapshot copied at checkout; `null` when the order has no shipping address. */
  shippingAddress: Record<string, unknown> | null
  /** Name of the payment method chosen at checkout; absent on callers that build a partial view. */
  paymentMethod?: string | null
  /** Where the customer collects it; `null` when it is sent. Absent like the ones above. */
  pickup?: string | null
  lines: OrderLineView[]
  payments: OrderPaymentView[]
  fulfillments: OrderFulfillmentView[]
  /** Lines of the shop's own apps for the buyer; absent on callers that build a partial view. */
  info?: OrderInfoLine[]
}

export type GetOrderInput = {
  orderPublicId: string
  channelId: number
  /** Shop: the session customer; another customer's order reads as missing. */
  customerId?: number
  /** Admin record-level policy; absent for the shop/guest read. */
  scope?: CompiledScope
}

/**
 * Order detail in one `batch` (order, lines, payments). Every query carries the same channel (and
 * customer) filter, so an order outside it is `null`, never a partial read.
 */
export async function getOrder(
  p: Pick<Platform, "batch">,
  input: GetOrderInput,
): Promise<OrderView | null> {
  const owner =
    input.customerId === undefined ? sql`1 = 1` : sql`"orders"."customer_id" = ${input.customerId}`
  const filters = sql`"orders"."public_id" = ${input.orderPublicId}
    AND "orders"."channel_id" = ${input.channelId} AND ${owner}`
  const where = withScope(input.scope ?? allowAllScope(), {
    table: orders,
    where: filters,
  }).where
  const [rows = [], lines = [], payments = [], fulfillments = [], tags = []] = await p.batch([
    sqlStatement(sql`SELECT "orders".*, c."public_id" AS "company_public_id", c."name" AS "company_name",
        (SELECT m."name" FROM "checkout_reservations" r
          JOIN "payment_methods" m ON m."id" = r."payment_method_id"
          WHERE r."id" = "orders"."reservation_id") AS "payment_method",
        (SELECT w."name" FROM "order_shipping_lines" s
          JOIN "shipping_methods" m ON m."id" = s."shipping_method_id"
          JOIN "stock_locations" w ON w."id" = m."pickup_location_id"
          WHERE s."order_id" = "orders"."id" LIMIT 1) AS "pickup"
      FROM "orders" LEFT JOIN "companies" c ON c."id" = "orders"."company_id"
      WHERE ${where ?? sql`1 = 1`}`),
    sqlStatement(sql`SELECT l."public_id", l."name", l."sku", l."quantity",
        l."unit_price_net", l."unit_price_gross", l."personalization", l."set_parts",
        ${personalizationLabelsSql(sql`l."variant_id"`)} AS "labels",
        (SELECT json_group_array(json_object('name', w."name", 'sku', v."sku",
            'units', json_extract(s."value", '$.units')))
          FROM json_each(l."stock_sources") s
          JOIN "stock_locations" w ON w."id" = json_extract(s."value", '$.locationId')
          JOIN "product_variants" v ON v."id" = json_extract(s."value", '$.variantId')
        ) AS "warehouses",
        ${returnableQuantitySql} AS "returnable",
        ${shippableQuantitySql} AS "shippable"
      FROM "order_lines" l JOIN "orders" ON "orders"."id" = l."order_id"
      WHERE ${where ?? sql`1 = 1`} ORDER BY l."id"`),
    sqlStatement(sql`SELECT p."public_id", p."amount", p."currency", p."state",
        p."refunded_amount" + p."external_refunded_amount" AS "refunded"
      FROM "payments" p JOIN "orders" ON "orders"."id" = p."order_id"
      WHERE ${where ?? sql`1 = 1`} ORDER BY p."id"`),
    sqlStatement(sql`SELECT f."state", f."carrier", f."tracking_number", f."tracking_url_template",
        f."delivered_at"
      FROM "fulfillments" f JOIN "orders" ON "orders"."id" = f."order_id"
      WHERE ${where ?? sql`1 = 1`} ORDER BY f."id"`),
    sqlStatement(sql`SELECT t."tag" FROM "order_tags" t JOIN "orders" ON "orders"."id" = t."order_id"
      WHERE ${where ?? sql`1 = 1`} ORDER BY t."tag"`),
  ])
  const o = rows[0]
  if (!o) return null
  return {
    publicId: String(o.public_id),
    number: String(o.number),
    state: String(o.state),
    paymentStatus: String(o.payment_status),
    fulfillmentStatus: String(o.fulfillment_status),
    currency: String(o.currency),
    subtotalNet: Number(o.subtotal_net),
    taxTotal: Number(o.tax_total),
    totalGross: Number(o.total_gross),
    discountTotal: Number(o.discount_total),
    shippingTotal: Number(o.shipping_total),
    paymentFee: Number(o.payment_fee),
    tip: Number(o.tip),
    stockException: Number(o.stock_exception) === 1,
    hasPersonalization: Number(o.has_personalization) === 1,
    placedAt: Number(o.placed_at),
    tags: tags.map((t) => String(t.tag)),
    company:
      o.company_public_id == null
        ? null
        : { publicId: String(o.company_public_id), name: String(o.company_name) },
    paymentTermsDays: o.payment_terms_days == null ? null : Number(o.payment_terms_days),
    paymentDueAt: o.payment_due_at == null ? null : Number(o.payment_due_at),
    lang: String(o.lang),
    shippingAddress: jsonRecord(o.shipping_address),
    paymentMethod: o.payment_method == null ? null : String(o.payment_method),
    pickup: o.pickup == null ? null : String(o.pickup),
    info: orderInfoOf(o.custom_fields),
    lines: lines.map((l) => ({
      publicId: String(l.public_id),
      name: String(l.name),
      sku: l.sku == null ? null : String(l.sku),
      quantity: Number(l.quantity),
      returnableQuantity: Number(l.returnable),
      shippableQuantity: Number(l.shippable),
      unitPriceNet: Number(l.unit_price_net),
      unitPriceGross: Number(l.unit_price_gross),
      personalization: jsonRecord(l.personalization),
      labels: personalizationLabels(l.labels, String(o.lang)),
      contents: contentsOf(l.set_parts),
      warehouses: parseJsonOr<OrderLineWarehouse[]>(String(l.warehouses), []),
    })),
    payments: payments.map((r) => ({
      publicId: String(r.public_id),
      amount: Number(r.amount),
      currency: String(r.currency),
      state: String(r.state),
      refunded: Number(r.refunded),
    })),
    fulfillments: fulfillments.map((r) => ({
      state: String(r.state),
      carrier: r.carrier == null ? null : String(r.carrier),
      trackingNumber: r.tracking_number == null ? null : String(r.tracking_number),
      trackingUrl: trackingUrl(
        r.tracking_url_template == null ? null : String(r.tracking_url_template),
        r.tracking_number == null ? null : String(r.tracking_number),
      ),
      deliveredAt: r.delivered_at == null ? null : Number(r.delivered_at),
    })),
  }
}
