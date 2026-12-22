import { modeField, type PaymentHandlerDefinition } from "@openmers/core"
import { stripeArgs } from "./args"
import { stripePaymentHandler } from "./handler"

export { createStripePaymentHandler } from "./handler"

/** Stripe for `payments` in `store.config.ts`; the admin enters the keys. */
export const stripe: PaymentHandlerDefinition = {
  handler: stripePaymentHandler,
  // keys come from the vault and the origin from the host, so none of the three is admin input
  args: stripeArgs.omit({ secretKey: true, webhookSecret: true, publicUrl: true }),
  hostArgs: (publicUrl) => ({ publicUrl }),
  form: {
    label: "Stripe",
    description: "Card and wallet payments on Stripe's own payment page.",
    fields: [
      modeField,
      {
        name: "capture",
        label: "Charge the card",
        kind: "select",
        defaultValue: "automatic",
        options: [
          { value: "automatic", label: "When the order is placed" },
          { value: "manual", label: "Later, from the order page" },
        ],
      },
    ],
    credentials: [
      { name: "secretKey", label: "Secret key", hint: "Starts with sk_test_ or sk_live_." },
      { name: "webhookSecret", label: "Webhook signing secret", hint: "Starts with whsec_." },
    ],
    webhookEvents: [
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
      "checkout.session.async_payment_failed",
      "checkout.session.expired",
      "charge.refunded",
      "refund.failed",
      "refund.updated",
    ],
  },
}
