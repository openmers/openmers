/** Minimal fetch contract so tests can inject a fake (the global `fetch` matches it). */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export const STRIPE_API = "https://api.stripe.com"
/** Pinned so an account-level upgrade never changes the shape of what is read here. */
export const STRIPE_VERSION = "2026-12-16.endive"

export type StripeConfig = { secretKey: string; timeoutMs: number; fetch: FetchLike }

export type StripeParams = { [key: string]: string | number | boolean | StripeParams }

/** Stripe refused the request and did nothing; everything else (5xx, network) stays a plain Error. */
export class StripeRefusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message)
    this.name = "StripeRefusal"
  }
}

/** `{ a: { b: 1 } }` → `a[b]=1`, the form encoding the API reads. */
export function encodeParams(params: StripeParams, prefix = ""): string[] {
  return Object.entries(params).flatMap(([key, value]) => {
    const name = prefix ? `${prefix}[${key}]` : key
    return typeof value === "object"
      ? encodeParams(value, name)
      : [`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`]
  })
}

/** One API call. A key is sent on writes only; the same key never charges or refunds twice. */
export async function stripeRequest<T>(
  config: StripeConfig,
  request:
    | { method: "GET"; path: string; params?: StripeParams }
    | { method: "POST"; path: string; params: StripeParams; idempotencyKey: string },
): Promise<T> {
  const encoded = encodeParams(request.params ?? {}).join("&")
  const post = request.method === "POST"
  const url = `${STRIPE_API}${request.path}${!post && encoded ? `?${encoded}` : ""}`
  const response = await config.fetch(url, {
    method: request.method,
    headers: {
      authorization: `Bearer ${config.secretKey}`,
      "stripe-version": STRIPE_VERSION,
      ...(post
        ? {
            "content-type": "application/x-www-form-urlencoded",
            "idempotency-key": request.idempotencyKey,
          }
        : {}),
    },
    ...(post ? { body: encoded } : {}),
    signal: AbortSignal.timeout(config.timeoutMs),
  })
  const body = (await response.json().catch(() => null)) as
    | (T & { error?: { code?: string; message?: string } })
    | null
  if (response.ok && body) return body
  const message = `Stripe: ${body?.error?.message ?? "request failed"} (http ${response.status})`
  // 409: the first request with this key is still running, so its result is not known yet
  if (body?.error && response.status < 500 && response.status !== 409) {
    throw new StripeRefusal(response.status, body.error.code, message)
  }
  throw new Error(message)
}
