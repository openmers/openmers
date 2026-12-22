import type { HandlerDef } from "../paymentHandlers"

/** What `admin.paymentMethods.handlers` answers for bank transfer, cash on delivery and Stripe. */
export const handlers: HandlerDef[] = [
  {
    code: "bankTransfer",
    label: "Bank transfer",
    description: "Manual transfer; the admin matches incoming payments by reference.",
    fields: [
      {
        name: "accountName",
        label: "Account name",
        kind: "string",
        maxLength: 140,
      },
      {
        name: "iban",
        label: "IBAN",
        kind: "string",
        compact: true,
        maxLength: 34,
        pattern: "^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$",
        patternHint: "Two country letters, two check digits and 10–30 alphanumeric characters.",
      },
      {
        name: "bankName",
        label: "Bank name",
        kind: "optionalString",
        maxLength: 140,
      },
      {
        name: "expiresInHours",
        label: "Reservation expires in hours",
        kind: "int",
        min: 1,
        max: 720,
        defaultValue: "72",
      },
    ],
  },
  {
    code: "cashOnDelivery",
    label: "Cash on delivery",
    description: "Paid at the door; the order is confirmed without a payment row.",
    fields: [
      {
        name: "fee",
        label: "Service fee",
        kind: "optionalInt",
        money: true,
        min: 0,
        hint: "Empty means no service fee.",
      },
    ],
  },
  {
    code: "stripe",
    label: "Stripe",
    description: "Card and wallet payments on Stripe's own payment page.",
    fields: [
      {
        name: "mode",
        label: "Mode",
        kind: "select",
        defaultValue: "sandbox",
        options: [
          {
            value: "sandbox",
            label: "Test",
          },
          {
            value: "live",
            label: "Live",
          },
        ],
        hint: "Test takes no real money. The keys must belong to the same mode.",
      },
      {
        name: "capture",
        label: "Charge the card",
        kind: "select",
        defaultValue: "automatic",
        options: [
          {
            value: "automatic",
            label: "When the order is placed",
          },
          {
            value: "manual",
            label: "Later, from the order page",
          },
        ],
      },
    ],
    credentials: [
      {
        name: "secretKey",
        label: "Secret key",
        hint: "Starts with sk_test_ or sk_live_.",
      },
      {
        name: "webhookSecret",
        label: "Webhook signing secret",
        hint: "Starts with whsec_.",
      },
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
]
