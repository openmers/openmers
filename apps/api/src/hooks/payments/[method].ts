import {
  applyNormalized,
  CheckoutError,
  getReservation,
  handleWebhook,
  loadChannels,
  logError,
  PaymentError,
  type PaymentMethod,
  type Platform,
  shopOrigin,
} from "@openmers/core"
import type { Context } from "hono"
import type { ContentfulStatusCode } from "hono/utils/http-status"
import type { CommerceConfigSource } from "../../commerce/config"
import type { AppEnv } from "../../http/env"
import { apiError } from "../../http/errors"
import { clientOf } from "../../middleware/rateLimit"

export type WebhookRouteOptions = {
  platform: Platform
  commerce: CommerceConfigSource
  publicUrl?: string
  storefrontUrl?: string
  now?: () => number
  log?: (message: string, error: unknown) => void
  /** Same client resolution as the rate limit middleware. */
  behindCloudflare?: boolean
  isProxy?: (address: string) => boolean
}

type Answer = [ContentfulStatusCode, "INVALID_INPUT" | "CONFLICT" | "NOT_FOUND" | "INTERNAL"]
type Log = (message: string, error: unknown) => void

const RETURN_PATH = "/checkout/return"

/**
 * Expected outcomes → status. Retryable (event before its payment, unknown kind) and an unknown
 * reservation answer 5xx so the provider delivers again (06 §3); a bad signature or a conflicting
 * event is final (4xx). The body is always the generic code + `requestId`.
 * Kept separate from `rpcOnError`: this route is outside the RPC app and needs a provider retry.
 */
function answer(error: unknown): Answer | null {
  if (error instanceof PaymentError) {
    if (error.retryable) return [503, "INTERNAL"]
    if (error.code === "INVALID_SIGNATURE" || error.code === "INVALID_INPUT") {
      return [400, "INVALID_INPUT"]
    }
    if (error.code === "NOT_FOUND") return [404, "NOT_FOUND"]
    return [409, "CONFLICT"]
  }
  if (error instanceof CheckoutError) {
    return error.code === "NOT_FOUND" ? [503, "INTERNAL"] : [409, "CONFLICT"]
  }
  return null
}

/** The provider calls the API's address; the shopper belongs on the shop of the reservation. */
async function toShop(
  c: Context<AppEnv>,
  opts: WebhookRouteOptions,
  rsv: { publicId: string; channelId: number },
): Promise<Response> {
  const channel = (await loadChannels(opts.platform)).find((item) => item.id === rsv.channelId)
  const origin = (channel && shopOrigin(channel, opts)) ?? ""
  return c.redirect(`${origin}${RETURN_PATH}?reservation=${encodeURIComponent(rsv.publicId)}`, 303)
}

/**
 * The shopper's browser came back from a hosted page (`browserReturn`): the body is untrusted, so
 * only its provider reference is used. Re-read the truth with `fetchStatus` and settle on the same
 * path as the webhook and the return page, so racing them yields one order. A reservation created
 * for a different payment method is never settled here. Order data is not returned; the browser
 * is redirected to the return page.
 */
async function browserReturn(
  c: Context<AppEnv>,
  opts: WebhookRouteOptions,
  method: PaymentMethod,
  reference: string,
  now: number,
  log: Log,
): Promise<Response> {
  // Without a known reservation: the one configured shop, else the same host.
  const lost = () =>
    c.redirect(`${opts.storefrontUrl?.replace(/\/+$/, "") ?? ""}${RETURN_PATH}`, 303)
  if (!method.handler.fetchStatus) return lost()
  try {
    const truth = await method.handler.fetchStatus({ now }, reference, method.args)
    if (truth.kind === "refundSync" || truth.reservationPublicId === "") return lost()
    const rsv = await getReservation(opts.platform, truth.reservationPublicId)
    // A reservation created for another method is not ours to settle on this provider.
    if (!rsv || rsv.paymentMethodId !== method.id) {
      log(`payment browser return ${method.code} ignored`, new Error("unknown reservation"))
      return lost()
    }
    await applyNormalized({ platform: opts.platform, now }, method, {
      ...truth,
      eventId: `return:${truth.reservationPublicId}`,
    })
    return await toShop(c, opts, rsv)
  } catch (error) {
    log(`payment browser return ${method.code} failed`, error)
    return lost()
  }
}

/**
 * The browser return is unsigned, so it gets the per-client budget the `/hooks/` exemption skips.
 * `null` lets the request through; a limiter error fails open like the middleware.
 */
async function returnLimited(
  c: Context<AppEnv>,
  opts: WebhookRouteOptions,
  code: string,
  log: Log,
): Promise<Response | null> {
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined
  const client = clientOf(
    (n) => c.req.header(n),
    env?.incoming?.socket?.remoteAddress,
    opts.behindCloudflare,
    opts.isProxy,
  )
  try {
    const result = await opts.platform.rateLimit(`hooks:return:${code}:${client}`)
    if (result.ok) return null
    const res = apiError(c, 429, "RATE_LIMITED")
    res.headers.set("Retry-After", String(Math.max(1, Math.ceil(result.retryAfter ?? 60))))
    return res
  } catch (error) {
    log(`payment browser return ${code} rate limit failed`, error)
    return null
  }
}

/**
 * `POST /hooks/payments/:method`, the single webhook route (22.9): it never knows the provider;
 * the method's handler verifies and normalizes. CSRF and rate limiting skip `/hooks/` (the
 * signature is the check); the unsigned browser return is limited here. An unknown or disabled
 * method is 404; internal errors never leak.
 * A hosted page's browser return is detected by the handler (`browserReturn`) before the signed
 * webhook flow, so the two never mix.
 */
export function paymentWebhook(opts: WebhookRouteOptions) {
  const log = opts.log ?? logError
  return async (c: Context<AppEnv>): Promise<Response> => {
    const now = opts.now?.() ?? Date.now()
    const config = await opts.commerce.get(now)
    const code = c.req.param("method") ?? ""
    // a provider's callback URL names its handler, while the shop may have named the method freely
    const method =
      config.payments.byCode(code) ?? config.payments.all().find((m) => m.handler.code === code)
    if (!method) return apiError(c, 404, "NOT_FOUND")
    const body = await c.req.text()
    const headers = c.req.raw.headers
    const reference = method.handler.browserReturn?.({ body, headers }) ?? null
    if (reference !== null) {
      const limited = await returnLimited(c, opts, method.code, log)
      return limited ?? browserReturn(c, opts, method, reference, now, log)
    }
    try {
      await handleWebhook({ platform: opts.platform, now }, { method, request: { body, headers } })
      return c.json({ ok: true })
    } catch (error) {
      const known = answer(error)
      log(`payment webhook ${method.code} failed`, error)
      return known ? apiError(c, known[0], known[1]) : apiError(c, 500, "INTERNAL")
    }
  }
}
