import {
  createIyzicoPaymentHandler,
  iyzicoArgs,
  iyzicoHandlerDefinition,
} from "@openmers/builtin-payment-iyzico"
import {
  PAYMENT_HANDLERS,
  type PaymentHandler,
  type Platform,
  registerPaymentHandler,
} from "@openmers/core"
import { providerSecret, withVaultSecrets } from "./providerHandler"

export const IYZICO_API_KEY = providerSecret("payment.iyzico.api_key")
export const IYZICO_SECRET_KEY = providerSecret("payment.iyzico.secret_key")
export const IYZICO_SECRETS = { apiKey: IYZICO_API_KEY, secretKey: IYZICO_SECRET_KEY }

/**
 * Admin-facing arguments: `mode` plus the secret-free settings. `apiKey`/`secretKey` come from the
 * vault and `callbackUrl` is derived from the public origin, so none of the three is admin input.
 */
export const iyzicoAdminArgs = iyzicoArgs.omit({ apiKey: true, secretKey: true, callbackUrl: true })

const CALLBACK_PATH = "/hooks/payments/iyzico"

/** Makes admin writes accept `handler_code: "iyzico"`; safe to call from every config build. */
export function registerIyzicoHandler(): void {
  if (PAYMENT_HANDLERS.has(iyzicoHandlerDefinition.handler.code)) return
  registerPaymentHandler({ handler: iyzicoHandlerDefinition.handler, args: iyzicoAdminArgs })
}

/** The iyzico handler bound to this platform. */
export function createIyzicoHandler(platform: Platform, publicUrl?: string): PaymentHandler {
  // Refund and capture run without the origin (worker job); checkout creation then reports it.
  const extra = publicUrl
    ? { callbackUrl: `${publicUrl.replace(/\/+$/, "")}${CALLBACK_PATH}` }
    : undefined
  return withVaultSecrets(platform, createIyzicoPaymentHandler(), IYZICO_SECRETS, extra)
}
