import {
  type CheckoutStart,
  type CheckoutTarget,
  type HandlerArgs,
  type HandlerCtx,
  type HandlerResult,
  PaymentError,
  type PaymentHandler,
  type PaymentRef,
} from "@openmers/core"
import { readArgs, type StripeArgs } from "./args"
import { type FetchLike, StripeRefusal, stripeRequest } from "./http"
import { toStripeAmount } from "./money"
import {
  type CheckoutSession,
  normalizeIntent,
  normalizeSession,
  type PaymentIntent,
  RESERVATION_KEY,
} from "./normalize"
import { verifyStripeWebhook } from "./webhook"

/** Stripe's shortest session is 30 minutes from its own clock; the rest is slack for ours. */
const SESSION_MS = 35 * 60_000

function sessionParams(ctx: HandlerCtx, target: CheckoutTarget, args: StripeArgs) {
  const shop = target.shopUrl ?? args.publicUrl
  if (!shop) throw new PaymentError("INVALID_INPUT", "Stripe return URL is not set")
  const origin = shop.replace(/\/+$/, "")
  const metadata = { [RESERVATION_KEY]: target.publicId }
  return {
    mode: "payment",
    client_reference_id: target.publicId,
    success_url: `${origin}/checkout/return?reservation=${encodeURIComponent(target.publicId)}`,
    cancel_url: `${origin}/checkout`,
    expires_at: Math.floor((ctx.now + SESSION_MS) / 1000),
    ...(target.email ? { customer_email: target.email } : {}),
    // the buyer pays exactly the reserved amount in the reserved currency
    adaptive_pricing: { enabled: false },
    metadata,
    payment_intent_data: { capture_method: args.capture, metadata },
    line_items: {
      0: {
        quantity: 1,
        price_data: {
          currency: target.currency.toLowerCase(),
          unit_amount: toStripeAmount(target.amount, target.currency),
          product_data: { name: "Order" },
        },
      },
    },
  }
}

/**
 * Stripe payment handler: hosted Checkout page for creation, the session or its payment intent for
 * re-reading truth, `capture` for authorized payments and refunds on the payment intent. Injected
 * `fetch` keeps tests offline.
 */
export function createStripePaymentHandler(deps: { fetch?: FetchLike } = {}): PaymentHandler {
  const doFetch: FetchLike = deps.fetch ?? ((input, init) => fetch(input, init))
  const configOf = (args: StripeArgs) => ({ ...args, fetch: doFetch })

  async function createCheckout(
    ctx: HandlerCtx,
    target: CheckoutTarget,
    handlerArgs: HandlerArgs,
  ): Promise<CheckoutStart> {
    const args = readArgs(handlerArgs)
    const params = sessionParams(ctx, target, args)
    const session = await stripeRequest<CheckoutSession>(configOf(args), {
      method: "POST",
      path: "/v1/checkout/sessions",
      params,
      idempotencyKey: `checkout:${target.publicId}`,
    })
    if (!session.url) throw new PaymentError("UNKNOWN_EVENT", "Stripe: session has no page")
    return {
      redirectUrl: session.url,
      session: { reference: session.id, expiresAt: params.expires_at * 1000 },
    }
  }

  async function fetchStatus(_ctx: HandlerCtx, reference: string, handlerArgs: HandlerArgs) {
    const config = configOf(readArgs(handlerArgs))
    const id = encodeURIComponent(reference)
    if (reference.startsWith("pi_")) {
      return normalizeIntent(
        await stripeRequest<PaymentIntent>(config, {
          method: "GET",
          path: `/v1/payment_intents/${id}`,
          params: { expand: { 0: "latest_charge.refunds" } },
        }),
      )
    }
    return normalizeSession(
      await stripeRequest<CheckoutSession>(config, {
        method: "GET",
        path: `/v1/checkout/sessions/${id}`,
        params: { expand: { 0: "payment_intent.latest_charge.refunds" } },
      }),
    )
  }

  /** A refusal is a known "no"; anything else is rethrown because the money may have moved. */
  async function write<T>(
    handlerArgs: HandlerArgs,
    path: string,
    params: Record<string, string | number>,
    idempotencyKey: string,
  ): Promise<T | { refused: string }> {
    try {
      const config = configOf(readArgs(handlerArgs))
      return await stripeRequest<T>(config, { method: "POST", path, params, idempotencyKey })
    } catch (error) {
      if (error instanceof StripeRefusal) return { refused: error.message }
      throw error
    }
  }

  async function capture(
    _ctx: HandlerCtx,
    payment: PaymentRef,
    amount: number,
    handlerArgs: HandlerArgs,
    opts: { idempotencyKey: string },
  ): Promise<HandlerResult> {
    const result = await write<PaymentIntent>(
      handlerArgs,
      `/v1/payment_intents/${encodeURIComponent(referenceOf(payment))}/capture`,
      { amount_to_capture: toStripeAmount(amount, payment.currency) },
      opts.idempotencyKey,
    )
    if ("refused" in result) return { ok: false, reason: result.refused }
    return result.status === "succeeded"
      ? { ok: true }
      : { ok: false, reason: `capture is ${result.status}` }
  }

  async function release(
    _ctx: HandlerCtx,
    payment: PaymentRef,
    handlerArgs: HandlerArgs,
    opts: { idempotencyKey: string },
  ): Promise<HandlerResult> {
    const path = `/v1/payment_intents/${encodeURIComponent(referenceOf(payment))}`
    const result = await write<PaymentIntent>(
      handlerArgs,
      `${path}/cancel`,
      {},
      opts.idempotencyKey,
    )
    if (!("refused" in result)) return { ok: true }
    // released before, by us or by hand at the provider
    const config = configOf(readArgs(handlerArgs))
    const intent = await stripeRequest<PaymentIntent>(config, { method: "GET", path })
    return intent.status === "canceled" ? { ok: true } : { ok: false, reason: result.refused }
  }

  async function refund(
    _ctx: HandlerCtx,
    payment: PaymentRef,
    amount: number,
    handlerArgs: HandlerArgs,
    opts: { idempotencyKey: string },
  ): Promise<HandlerResult> {
    const result = await write<{ id: string; status: string | null }>(
      handlerArgs,
      "/v1/refunds",
      { payment_intent: referenceOf(payment), amount: toStripeAmount(amount, payment.currency) },
      opts.idempotencyKey,
    )
    if ("refused" in result) return { ok: false, reason: result.refused }
    if (result.status === "failed" || result.status === "canceled") {
      return { ok: false, reason: `refund is ${result.status}` }
    }
    return { ok: true, providerRefundId: result.id }
  }

  return {
    code: "stripe",
    kind: "hosted",
    createCheckout,
    verifyWebhook: (ctx, request, args) => verifyStripeWebhook(readArgs(args), request, ctx.now),
    fetchStatus,
    capture,
    release,
    refund,
  }
}

function referenceOf(payment: PaymentRef): string {
  if (!payment.reference) throw new PaymentError("INVALID_INPUT", "Stripe: reference missing")
  return payment.reference
}

/** Default handler backed by the global `fetch`; register it by its `code`. */
export const stripePaymentHandler: PaymentHandler = createStripePaymentHandler()
