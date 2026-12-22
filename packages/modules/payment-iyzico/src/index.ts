import { modeField, type PaymentHandlerDefinition } from "@openmers/core"
import { iyzicoArgs } from "./args"
import { iyzicoPaymentHandler } from "./handler"

export { createIyzicoPaymentHandler } from "./handler"

/** iyzico for `payments` in `store.config.ts`; the admin enters the keys. */
export const iyzico: PaymentHandlerDefinition = {
  handler: iyzicoPaymentHandler,
  // keys come from the vault and the callback from the host, so none of the three is admin input
  args: iyzicoArgs.omit({ apiKey: true, secretKey: true, callbackUrl: true }),
  hostArgs: (publicUrl) => ({ callbackUrl: `${publicUrl}/hooks/payments/iyzico` }),
  form: {
    label: "iyzico",
    description: "Card payments on iyzico's own payment page.",
    fields: [
      modeField,
      {
        name: "locale",
        label: "Payment page language",
        kind: "select",
        defaultValue: "tr",
        options: [
          { value: "tr", label: "Turkish" },
          { value: "en", label: "English" },
        ],
      },
    ],
    credentials: [
      { name: "apiKey", label: "API key" },
      { name: "secretKey", label: "Secret key" },
    ],
    webhookEvents: [],
  },
}
