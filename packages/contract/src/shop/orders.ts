import { z } from "zod"
import { pageSchema } from "../shared/pagination"
import { procedure } from "../shared/procedure"

// Orders (07-siparis): shop sees only its own orders (another customer's is 404); a guest reads
// one order with the revocable `otk_…` token. RPC only, `no-store`; no internal ids.

const money = z.number().int()

export const orderRefSchema = z.object({ id: z.string(), number: z.string() })

export const orderSummarySchema = z.object({
  id: z.string(),
  number: z.string(),
  state: z.string(),
  paymentStatus: z.string(),
  fulfillmentStatus: z.string(),
  currency: z.string(),
  totalGross: money,
  hasPersonalization: z.boolean(),
  /** Checkout could not reserve stock; the order holds nothing. */
  stockException: z.boolean(),
  placedAt: z.number().int(),
})

export const orderViewSchema = orderSummarySchema.extend({
  subtotalNet: money,
  taxTotal: money,
  discountTotal: money,
  shippingTotal: money,
  /** The part of `shippingTotal` charged for the payment method, e.g. cash on delivery. */
  paymentFee: money,
  /** Extra for the staff; in `totalGross` only. */
  tip: money,
  /** Snapshotted company payment terms in days; `null` when the order has no fixed terms. */
  paymentTermsDays: z.number().int().nullable(),
  /** Set for an order that is paid later; epoch ms. */
  paymentDueAt: z.number().int().nullish(),
  /** Address copied at checkout; `null` when nothing ships. */
  shippingAddress: z.record(z.string(), z.unknown()).nullable(),
  /** Name of the payment method chosen at checkout. */
  paymentMethod: z.string().nullable(),
  /** What the shop's own apps tell the buyer, e.g. a licence number. */
  info: z.array(z.object({ label: z.string(), value: z.string() })),
  lines: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      sku: z.string().nullable(),
      quantity: z.number().int(),
      /** Delivered minus earlier non-rejected returns; the return form's max. */
      returnableQuantity: z.number().int(),
      /** What a set was made of when it was sold, per piece; empty for an ordinary line. */
      contents: z.array(
        z.object({ sku: z.string(), name: z.string(), quantity: z.number().int() }),
      ),
      unitPriceNet: money,
      unitPriceGross: money,
      personalization: z.record(z.string(), z.unknown()).nullable(),
      /** Field key → what the product calls the field; a field it no longer has is missing. */
      labels: z.record(z.string(), z.string()),
      /** Field key → short-lived signed link of an uploaded personalization image. */
      images: z.record(z.string(), z.string()),
    }),
  ),
  payments: z.array(
    z.object({
      id: z.string(),
      amount: money,
      currency: z.string(),
      state: z.string(),
      refunded: money,
    }),
  ),
  /** Name of the place where the buyer collects the order; `null` when it is sent. */
  pickup: z.string().nullable().optional(),
  fulfillments: z.array(
    z.object({
      state: z.string(),
      carrier: z.string().nullable(),
      trackingNumber: z.string().nullable(),
      /** The carrier's page for this parcel. */
      trackingUrl: z.string().nullable(),
      deliveredAt: z.number().int().nullable(),
    }),
  ),
})

/** The order on its own page, with its messages on Telegram; null when the buyer did not ask for them. */
export const orderPageSchema = orderViewSchema.extend({
  /** `url` opens the shop's bot; `on` once the buyer started it. */
  telegram: z.object({ on: z.boolean(), url: z.string() }).nullable(),
})

export const orderCursorInput = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.number().int().min(1).max(100).optional(),
})

export const shopOrders = {
  list: procedure.input(orderCursorInput).output(pageSchema(orderSummarySchema)),
  get: procedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(z.object({ order: orderPageSchema })),
  guest: procedure
    .input(z.object({ token: z.string().min(5).max(200) }))
    .output(z.object({ order: orderPageSchema })),
  /** Mails the buyer the link of an order; the answer is the same when nothing matches. */
  sendLink: procedure
    .input(z.object({ number: z.string().trim().min(1).max(64), email: z.email().max(254) }))
    .output(z.object({ ok: z.literal(true) })),
  /** Own unpaid, unshipped order only; another customer's is 404, a paid or shipped one 409. */
  cancel: procedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(z.object({ ok: z.literal(true) })),
  /** Printable order summary; shipping documents stay admin-only. */
  document: procedure
    .input(
      z.union([
        z.object({ id: z.string().min(1).max(64) }),
        z.object({ token: z.string().min(5).max(200) }),
      ]),
    )
    .output(z.object({ html: z.string(), filename: z.string(), version: z.number().int() })),
}
