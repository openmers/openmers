import {
  type HandlerArgs,
  type PaymentHandler,
  type Platform,
  type SecretRef,
  useSecret,
} from "@openmers/core"

/** Handler argument name → vault address; the payment method row never holds provider credentials. */
export type ProviderSecrets = Readonly<Record<string, SecretRef>>

/** One provider credential in the shop-wide vault scope. */
export function providerSecret(key: string): SecretRef {
  return { scope: "global", scopeId: 0, key }
}

/**
 * Binds a provider handler to this platform: every call reads fresh vault values just before the
 * provider is invoked and merges them, with the host-derived `extra`, over the stored arguments.
 */
export function withVaultSecrets(
  platform: Platform,
  base: PaymentHandler,
  secrets: ProviderSecrets,
  extra: HandlerArgs = {},
): PaymentHandler {
  const resolve = async (args: HandlerArgs): Promise<HandlerArgs> => {
    const values = await Promise.all(
      Object.entries(secrets).map(([name, ref]) =>
        useSecret(platform, ref, (value) => [name, value] as const),
      ),
    )
    return { ...args, ...extra, ...Object.fromEntries(values) }
  }
  const { fetchStatus, capture, refund } = base
  return {
    ...base,
    createCheckout: async (ctx, target, args) =>
      base.createCheckout(ctx, target, await resolve(args)),
    verifyWebhook: async (ctx, request, args) =>
      base.verifyWebhook(ctx, request, await resolve(args)),
    ...(fetchStatus && {
      fetchStatus: async (ctx, reference, args) => fetchStatus(ctx, reference, await resolve(args)),
    }),
    ...(capture && {
      capture: async (ctx, payment, amount, args, opts) =>
        capture(ctx, payment, amount, await resolve(args), opts),
    }),
    ...(refund && {
      refund: async (ctx, payment, amount, args, opts) =>
        refund(ctx, payment, amount, await resolve(args), opts),
    }),
  }
}
