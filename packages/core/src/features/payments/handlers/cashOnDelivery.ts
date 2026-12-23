import { z } from "zod"
import type { PaymentHandler } from "../port/paymentHandler"
import type { HandlerForm } from "../registry/handlerForm"
import { parseArgs } from "./bankTransfer"

export const cashOnDeliveryArgs = z.object({
  /** Optional service fee in minor units, added to the order with the delivery cost. */
  fee: z.number().int().min(0).default(0),
  /** `sms`: the buyer types a code sent to their phone before the order is placed. */
  phoneCode: z.enum(["off", "sms"]).default("off"),
})

/**
 * Cash on delivery (06 §9): the order is settled on order confirmation without a payment row
 * (payment status `awaiting`); collection is marked at delivery.
 */
export const cashOnDelivery: PaymentHandler = {
  code: "cashOnDelivery",
  kind: "manual",
  settleOnConfirm: true,
  async createCheckout(_ctx, target, args) {
    parseArgs(cashOnDeliveryArgs, args)
    return { pending: true, instructions: { currency: target.currency } }
  },
  fee: (args) => parseArgs(cashOnDeliveryArgs, args).fee,
  // nothing signs a cash payment: every webhook is rejected
  async verifyWebhook() {
    return null
  },
}

export const cashOnDeliveryForm: HandlerForm = {
  label: "Cash on delivery",
  description: "Paid at the door; the order is confirmed without a payment row.",
  fields: [
    {
      name: "fee",
      label: "Service fee",
      kind: "optionalInt",
      money: true,
      min: 0,
      hint: "Added to the delivery cost of the order. Empty means no service fee.",
    },
    {
      name: "phoneCode",
      label: "Confirm the phone by SMS",
      kind: "select",
      defaultValue: "off",
      options: [
        { value: "off", label: "No" },
        { value: "sms", label: "Yes, with a code" },
      ],
      hint: "Keeps out orders with a made-up number. Skipped while SMS is not set up.",
    },
  ],
}
