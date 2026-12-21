import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { methodMismatchSchema, pendingTransferSchema } from "./orderSchemas"

// Admin payments (06-odeme §5): channel-scoped, every write audited. Actions use `orders:write`
// (no separate payments permission in the dictionary).

const id = z.string().min(1).max(64)
const ok = z.literal(true)

export const adminPaymentsCapture = adminProcedure("orders:write")
  .meta(agentTool({ risk: "money", summary: "Capture an authorized payment." }))
  .input(z.object({ id, amount: z.number().int().min(1).optional() }))
  .output(z.object({ ok, state: z.string() }))

/** Same `idempotencyKey` = same refund (double click); also passed to the provider. */
export const adminPaymentsRefund = adminProcedure("orders:write")
  .meta(agentTool({ risk: "money", summary: "Refund a payment, fully or in part." }))
  .input(
    z.object({
      id,
      amount: z.number().int().min(1),
      idempotencyKey: z.string().min(8).max(128),
      reason: z.string().trim().max(500).optional(),
    }),
  )
  .output(z.object({ refund: z.string(), state: z.string() }))

/** The order's own manual method only (cash on delivery, invoice); a provider reports its payments. */
export const adminPaymentsMarkPaid = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "money",
      summary:
        "Record the unpaid rest of an order as received by hand, e.g. cash collected on delivery. Only when orders_get returns payableByHand.",
    }),
  )
  .input(z.object({ order: id }))
  .output(z.object({ payment: z.string(), amount: z.number().int() }))

/** Payments are refunded with `refund`; this returns the store credit the order spent. */
export const adminPaymentsRefundCredit = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "money",
      summary:
        "Return store credit an order spent to the customer's balance, fully or in part. Refunding a payment does not return the credit part.",
    }),
  )
  .input(
    z.object({
      order: id,
      amount: z.number().int().min(1),
      idempotencyKey: z.string().min(8).max(128),
    }),
  )
  .output(z.object({ returned: z.number().int() }))

/** Bank transfer received: settles the pending reservation; repeating returns the same order. */
export const adminPaymentsConfirmTransfer = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "money",
      summary: "Confirm a bank transfer and settle its reserved order.",
    }),
  )
  .input(z.object({ reservation: id }))
  .output(z.object({ order: z.string(), number: z.string(), created: z.boolean() }))

/** Manual-transfer reservations still waiting for money, newest first. */
export const adminPaymentsPendingTransfers = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List bank-transfer reservations waiting for confirmation.",
    }),
  )
  .output(z.object({ items: z.array(pendingTransferSchema) }))

/** Refused events of another method whose checkout never became an order, newest first. */
export const adminPaymentsMethodMismatches = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List refused payment events whose method differs from a checkout without an order.",
    }),
  )
  .output(z.object({ items: z.array(methodMismatchSchema) }))

export const adminPayments = {
  capture: adminPaymentsCapture,
  refund: adminPaymentsRefund,
  markPaid: adminPaymentsMarkPaid,
  refundCredit: adminPaymentsRefundCredit,
  confirmTransfer: adminPaymentsConfirmTransfer,
  pendingTransfers: adminPaymentsPendingTransfers,
  methodMismatches: adminPaymentsMethodMismatches,
}
