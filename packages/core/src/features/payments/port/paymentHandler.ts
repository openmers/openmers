import type { z } from "zod"
import type { addressFields } from "../../../lib/address"

type Address = z.output<typeof addressFields>

/**
 * Payment handler port (06-odeme §2). The webhook route never knows the provider: it hands the raw
 * request to `verifyWebhook` and acts on the `Normalized` result. Provider keys come from the
 * secrets vault through `args`; rows never hold secrets.
 */
export type HandlerArgs = Readonly<Record<string, unknown>>

export type HandlerCtx = { now: number }

/** What a webhook route passes on; `headers` matches the web `Headers` reader. */
export type WebhookRequest = {
  body: string
  headers: { get(name: string): string | null }
}

type EventBase = {
  /** Provider event id: the idempotency boundary for refund events. */
  eventId: string
}

/** One of four outcomes; amounts are integer minor units. */
export type Normalized =
  | (EventBase & {
      kind: "paid"
      reservationPublicId: string
      /** Provider payment reference (unique per method). */
      reference: string
      amount: number
      currency: string
      /** `false`: authorization only (capture later). */
      captured: boolean
    })
  | (EventBase & {
      kind: "release"
      reservationPublicId: string
      reference?: string
      /**
       * A failed attempt the shopper may retry on the same hosted session (e.g. a declined card):
       * the hold is kept as pending until the stored `ProviderSession.expiresAt` passes.
       */
      retryable?: boolean
    })
  | (EventBase & { kind: "pending"; reservationPublicId: string; reference?: string })
  | (EventBase & {
      kind: "refundSync"
      reference: string
      /** Cumulative absolute refunded amount reported by the provider (never a delta). */
      refundedAmount: number
      currency: string
      providerRefundId?: string
    })

/**
 * A refund the provider had accepted did not reach the customer. Only a webhook says so, and it is
 * final, so it is applied as sent and not re-read.
 */
export type RefundRejected = {
  kind: "refundFailed"
  reference: string
  providerRefundId: string
  amount: number
  currency: string
}

/** An authentic event that is not about a payment of this shop: answered 200, nothing is written. */
export type WebhookIgnored = { kind: "ignored" }

export type CheckoutTarget = {
  publicId: string
  amount: number
  currency: string
  /** The buyer's e-mail address, so a hosted page can prefill it. */
  email?: string
  /** What the buyer typed at checkout; providers use it for their own fraud checks. */
  shippingAddress?: Address | null
  billingAddress?: Address | null
  /** Address the buyer's browser connected from; absent for an order an admin creates. */
  clientIp?: string
  /** Address of the shop the buyer is on (no trailing slash); a hosted page sends them back there. */
  shopUrl?: string
}

/** The provider's own checkout session; reconciliation looks it up by `reference`. */
export type ProviderSession = {
  reference: string
  /** Epoch ms after which the provider no longer accepts a payment on this session. */
  expiresAt?: number
}

export type CheckoutStart = (
  | { redirectUrl: string }
  | { pending: true; instructions?: Readonly<Record<string, unknown>> }
) & { session?: ProviderSession }

export type PaymentRef = {
  publicId: string
  reference: string | null
  amount: number
  currency: string
}

export type HandlerResult = { ok: true; providerRefundId?: string } | { ok: false; reason: string }

/** Subscription capabilities, typed only (06 §8); no implementation in the core yet. */
export type BillingCapabilities =
  | { billing: "self"; createSetup: unknown; chargeSaved: unknown; fetchChargeByKey: unknown }
  | {
      billing: "provider"
      syncPlan: unknown
      createSubscriptionCheckout: unknown
      manageSubscription: unknown
      portalUrl: unknown
    }

export interface PaymentHandler {
  readonly code: string
  /** `manual`: bank transfer, cash on delivery; settled by an admin, not a webhook. */
  readonly kind: "hosted" | "manual"
  readonly merchantOfRecord?: boolean
  /** Manual method whose order is placed on confirmation without money (cash on delivery). */
  readonly settleOnConfirm?: boolean
  /** Offered only to companies with payment terms (`companyTerms`). */
  readonly needsTerms?: boolean
  /** Added to the order when the buyer pays this way; minor units, channel default currency. */
  fee?(args: HandlerArgs): number
  readonly subscriptions?: BillingCapabilities
  createCheckout(ctx: HandlerCtx, target: CheckoutTarget, args: HandlerArgs): Promise<CheckoutStart>
  /** Verifies the signature (constant time) and normalizes; `null` = not authentic. */
  verifyWebhook(
    ctx: HandlerCtx,
    request: WebhookRequest,
    args: HandlerArgs,
  ): Promise<Normalized | RefundRejected | WebhookIgnored | null>
  /**
   * Pure: returns the provider reference when the request is the shopper's browser coming back
   * from a hosted page, else `null`. The webhook route then re-reads the truth with `fetchStatus`.
   */
  browserReturn?(request: WebhookRequest): string | null
  /** Re-reads the truth from the provider (webhooks are untrusted nudges). */
  fetchStatus?(ctx: HandlerCtx, reference: string, args: HandlerArgs): Promise<Normalized>
  /** `idempotencyKey` is deterministic per payment and amount: forward it where the provider supports one. */
  capture?(
    ctx: HandlerCtx,
    payment: PaymentRef,
    amount: number,
    args: HandlerArgs,
    opts: { idempotencyKey: string },
  ): Promise<HandlerResult>
  /** Gives an authorized amount back to the card without capturing it; an already released one is ok. */
  release?(
    ctx: HandlerCtx,
    payment: PaymentRef,
    args: HandlerArgs,
    opts: { idempotencyKey: string },
  ): Promise<HandlerResult>
  /** May throw on timeout: the refund then stays `unknown` and is never retried blindly. */
  refund?(
    ctx: HandlerCtx,
    payment: PaymentRef,
    amount: number,
    args: HandlerArgs,
    opts: { idempotencyKey: string },
  ): Promise<HandlerResult>
}
