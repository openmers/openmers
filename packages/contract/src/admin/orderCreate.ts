import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { shopAddressInput } from "../shop/account"

// Admin manual order (phone / bank transfer): the same reservation and settlement path as checkout,
// priced by the server. Only manual payment methods; nothing is ever charged.

const id = z.string().min(1).max(64)

export const orderCreatedSchema = z.object({
  reservation: z.string(),
  expiresAt: z.number().int(),
  /** Set when the method places the order at once (cash on delivery). */
  order: z.object({ id: z.string(), number: z.string() }).nullable(),
  /** Bank details and reference to send to the customer; `null` once an order exists. */
  instructions: z.record(z.string(), z.unknown()).nullable(),
  totals: z.object({ currency: z.string(), gross: z.number().int() }),
})

/** Manual payment methods and shipping methods of the request channel the create form offers. */
export const adminOrdersCreateOptions = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List the manual payment methods and shipping methods a manual order can use in the current channel.",
    }),
  )
  .output(
    z.object({
      currency: z.string(),
      paymentMethods: z.array(
        z.object({
          code: z.string(),
          name: z.string(),
          settlesOnConfirm: z.boolean(),
          /** Added to the order when it is paid this way, in minor units of `currency`. */
          fee: z.number().int(),
        }),
      ),
      shippingMethods: z.array(z.object({ id: z.string(), name: z.string() })),
    }),
  )

/** Same `idempotencyKey` + body = same result (double click, agent retry). */
export const adminOrdersCreate = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Create a manual order for an existing customer with variant lines, a shipping address and method and a manual payment method (bank transfer or cash on delivery). Prices come from the server; nothing is charged. A bank transfer waits for confirmation as a pending transfer; cash on delivery places the order awaiting payment.",
    }),
  )
  .input(
    z.object({
      idempotencyKey: z.string().min(8).max(128),
      customer: id,
      lines: z
        .array(z.object({ variant: id, quantity: z.number().int().min(1).max(9999) }))
        .min(1)
        .max(100),
      shippingAddress: shopAddressInput,
      /** Omitted when billing equals shipping. */
      billingAddress: shopAddressInput.optional(),
      /** Omitted for orders with nothing to ship. */
      shippingMethod: id.optional(),
      /** Code of a manual payment method linked to the channel. */
      paymentMethod: z.string().min(1).max(64),
      /** Public id of one of the customer's companies; required when the customer has 2+ memberships. */
      company: z.string().min(1).max(64).optional(),
      note: z.string().trim().max(5000).optional(),
    }),
  )
  .output(orderCreatedSchema)
