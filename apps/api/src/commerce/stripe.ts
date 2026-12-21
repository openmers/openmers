import {
  createStripePaymentHandler,
  stripeArgs,
  stripeHandlerDefinition,
} from "@openmers/builtin-payment-stripe"
import {
  PAYMENT_HANDLERS,
  type PaymentHandler,
  type Platform,
  registerPaymentHandler,
} from "@openmers/core"
import { providerSecret, withVaultSecrets } from "./providerHandler"

export const STRIPE_SECRETS = {
  secretKey: providerSecret("payment.stripe.secret_key"),
  webhookSecret: providerSecret("payment.stripe.webhook_secret"),
}

/** Admin-facing arguments; the keys come from the vault, the return URL from the public origin. */
const stripeAdminArgs = stripeArgs.omit({ secretKey: true, webhookSecret: true, publicUrl: true })

/** Makes admin writes accept `handler_code: "stripe"`; safe to call from every config build. */
export function registerStripeHandler(): void {
  if (PAYMENT_HANDLERS.has(stripeHandlerDefinition.handler.code)) return
  registerPaymentHandler({ handler: stripeHandlerDefinition.handler, args: stripeAdminArgs })
}

/** The Stripe handler bound to this platform. */
export function createStripeHandler(platform: Platform, publicUrl?: string): PaymentHandler {
  const extra = publicUrl ? { publicUrl } : undefined
  return withVaultSecrets(platform, createStripePaymentHandler(), STRIPE_SECRETS, extra)
}
