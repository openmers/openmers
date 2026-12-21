import { IYZICO_SECRETS } from "./iyzico"
import type { ProviderSecrets } from "./providerHandler"
import { STRIPE_SECRETS } from "./stripe"

/** Handler code → the credentials an admin has to enter before the provider can be used. */
export const PROVIDER_SECRETS: Readonly<Record<string, ProviderSecrets>> = {
  iyzico: IYZICO_SECRETS,
  stripe: STRIPE_SECRETS,
}
