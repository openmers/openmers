import { z } from "zod"
import type { PaymentHandler } from "../port/paymentHandler"
import type { HandlerForm } from "../registry/handlerForm"

export const payByInvoiceArgs = z.object({})

/**
 * Pay later on the company's terms: the order is placed without money and is due the company's number
 * of days later. An admin marks it paid when the money arrives.
 */
export const payByInvoice: PaymentHandler = {
  code: "payByInvoice",
  kind: "manual",
  settleOnConfirm: true,
  needsTerms: true,
  async createCheckout(_ctx, target) {
    return { pending: true, instructions: { currency: target.currency } }
  },
  // nothing signs a manual payment: every webhook is rejected
  async verifyWebhook() {
    return null
  },
}

export const payByInvoiceForm: HandlerForm = {
  label: "Pay later by invoice",
  description:
    "Only for approved companies with payment terms and no overdue order. The order is due after their number of days.",
  fields: [],
}
