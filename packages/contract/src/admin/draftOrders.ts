import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { cursorInputSchema, pageSchema } from "../shared/pagination"
import { shopAddressInput } from "../shop/account"
import { orderCreatedSchema } from "./orderCreate"

const id = z.string().min(1).max(64)
const money = z.number().int()
const amount = z.number().int().min(0).max(1_000_000_000_000)
const ref = z.object({ id, version: z.number().int().min(0) })
const ok = z.object({ ok: z.literal(true) })
const address = z.record(z.string(), z.unknown()).nullable()

const discountSchema = z.object({
  /** `value` is basis points for `percent` (1000 = 10%), minor units for `amount`. */
  kind: z.enum(["percent", "amount"]),
  value: z.number().int().min(0),
  name: z.string().trim().max(200).nullable(),
})

const summary = z.object({
  id: z.string(),
  number: z.string(),
  /** `paying`: a payment is under way or a transfer is awaited. */
  status: z.enum(["open", "sent", "paying", "ordered"]),
  version: z.number().int(),
  currency: z.string(),
  note: z.string().nullable(),
  customer: z.object({ id: z.string(), name: z.string() }).nullable(),
  email: z.string().nullable(),
  order: z.object({ id: z.string(), number: z.string() }).nullable(),
  /** The order whose returned goods this draft replaces. */
  exchangeOf: z.object({ id: z.string(), number: z.string() }).nullish(),
  units: z.number().int(),
  sentAt: z.number().int().nullable(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const input = z.object({
  customer: id.nullish(),
  /** Where the payment link goes; the customer's own address when omitted. */
  email: z.email().max(254).nullish(),
  lines: z
    .array(
      z
        .object({
          variant: id.optional(),
          /** An item that is not in the catalog: a name, a price and whether it is shipped. */
          name: z.string().trim().min(1).max(200).optional(),
          physical: z.boolean().optional(),
          quantity: z.number().int().min(1).max(9999),
          /** Agreed price of one in minor units; the shop's price when omitted. */
          unitPrice: amount.optional(),
        })
        .refine((line) => (line.variant === undefined) !== (line.name === undefined), {
          message: "give a variant or a name",
        }),
    )
    .min(1)
    .max(100),
  discount: discountSchema.nullish(),
  shippingMethod: id.nullish(),
  /** Agreed delivery fee in minor units; the method's own fee when omitted. */
  shippingAmount: amount.nullish(),
  shippingAddress: shopAddressInput.nullish(),
  /** Omitted when billing equals shipping. */
  billingAddress: shopAddressInput.nullish(),
  /** Seen by the shop only. */
  note: z.string().trim().max(5000).nullish(),
})

export const adminDraftOrders = {
  list: adminProcedure("orders:read")
    .meta(agentTool({ risk: "read", summary: "List draft orders of the current channel." }))
    .input(cursorInputSchema)
    .output(pageSchema(summary)),
  get: adminProcedure("orders:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "Read a draft order with its lines, totals, payment link and what still stops it from being ordered.",
      }),
    )
    .input(z.object({ id }))
    .output(
      summary.extend({
        lines: z.array(
          z.object({
            /** `null` for an item that is not in the catalog. */
            variant: z.string().nullable(),
            name: z.string(),
            sku: z.string().nullable(),
            physical: z.boolean(),
            quantity: z.number().int(),
            unitPrice: money.nullable(),
            amount: money.nullable(),
          }),
        ),
        discount: discountSchema.nullable(),
        shippingMethod: z.string().nullable(),
        shippingAmount: money.nullable(),
        shippingAddress: address,
        billingAddress: address,
        totals: z.object({
          subtotal: money,
          discount: money,
          shipping: money,
          tax: money,
          gross: money,
        }),
        /** Opens the checkout of this order for whoever has it; `null` once ordered. */
        link: z.string().nullable(),
        /** The first thing missing before an order can be made here. */
        missing: z.enum(["price", "address", "shipping", "contact"]).nullable(),
      }),
    ),
  create: adminProcedure("orders:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Prepare a draft order: catalog variants or free items, agreed prices, a discount and a delivery fee. Nothing is ordered or sent.",
      }),
    )
    .input(input)
    .output(ok.extend({ id: z.string() })),
  fromOrder: adminProcedure("orders:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Start a draft order with the items, customer, addresses and delivery of an existing order, at today's prices. Personalization is not taken over.",
      }),
    )
    .input(z.object({ order: id }))
    .output(ok.extend({ id: z.string() })),
  update: adminProcedure("orders:write")
    .meta(agentTool({ risk: "write", summary: "Replace everything a draft order holds." }))
    .input(input.extend(ref.shape))
    .output(ok),
  delete: adminProcedure("orders:write")
    .meta(agentTool({ risk: "destructive", summary: "Delete a draft order that was not ordered." }))
    .input(ref)
    .output(ok),
  send: adminProcedure("orders:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "E-mail the customer the payment link of a draft order.",
      }),
    )
    .input(z.object({ id, message: z.string().trim().max(2000).optional() }))
    .output(ok),
  complete: adminProcedure("orders:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Turn a draft into an order with a manual payment method (bank transfer or cash on delivery); nothing is charged.",
      }),
    )
    .input(ref.extend({ paymentMethod: z.string().min(1).max(64) }))
    .output(orderCreatedSchema),
}
