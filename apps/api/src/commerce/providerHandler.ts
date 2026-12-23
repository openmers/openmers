import {
  type HandlerArgs,
  type PaymentHandler,
  type PaymentHandlerDefinition,
  type Platform,
  type SecretRef,
  useSecret,
} from "@openmers/core"

/** Vault address of one credential, e.g. (`iyzico`, `apiKey`) → `payment.iyzico.api_key`. */
export function providerSecret(handlerCode: string, name: string): SecretRef {
  const key = name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
  return { scope: "global", scopeId: 0, key: `payment.${handlerCode}.${key}` }
}

/**
 * Binds a payment module to this platform: every call reads its credentials from the vault just
 * before the provider is invoked and merges them, with the host's own arguments, over the stored
 * ones. The payment method row never holds a credential.
 */
export function bindProvider(
  platform: Platform,
  definition: PaymentHandlerDefinition,
  publicUrl?: string,
): PaymentHandler {
  const base = definition.handler
  const credentials = definition.form.credentials ?? []
  // refund and capture run without the origin (worker job); checkout creation then reports it
  const extra = publicUrl ? definition.hostArgs?.(publicUrl.replace(/\/+$/, "")) : undefined
  const resolve = async (args: HandlerArgs): Promise<HandlerArgs> => {
    const values = await Promise.all(
      credentials.map(({ name }) =>
        useSecret(platform, providerSecret(base.code, name), (value) => [name, value] as const),
      ),
    )
    return { ...args, ...extra, ...Object.fromEntries(values) }
  }
  const { fetchStatus, capture, release, refund } = base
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
    ...(release && {
      release: async (ctx, payment, args, opts) => release(ctx, payment, await resolve(args), opts),
    }),
    ...(refund && {
      refund: async (ctx, payment, amount, args, opts) =>
        refund(ctx, payment, amount, await resolve(args), opts),
    }),
  }
}
