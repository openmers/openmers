import { resend } from "@openmers/builtin-email-resend"
import { smtp } from "@openmers/builtin-email-smtp"
import { iyzico } from "@openmers/builtin-payment-iyzico"
import { stripe } from "@openmers/builtin-payment-stripe"
import { defineStore } from "@openmers/core"

// Build-time config for this store: the modules it ships with and its custom fields.
// Anything that does not need code belongs in the admin settings, not here.
export default defineStore({
  // Offered next to bank transfer and cash on delivery; keys are entered on the payment method page.
  payments: [stripe, iyzico],
  // The one whose environment variable is set sends the e-mail.
  email: [resend, smtp],
  customFields: {},
})
