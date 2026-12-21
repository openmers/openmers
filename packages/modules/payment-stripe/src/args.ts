import { PaymentError } from "@openmers/core"
import { z } from "zod"

/**
 * Runtime arguments of the Stripe handler. `mode` and `capture` live in `handler_args`;
 * `secretKey`/`webhookSecret` are merged in from the secrets vault by the host right before the
 * handler is called, and must never be persisted or logged.
 */
export const stripeArgs = z.object({
  /** No default: a method must say explicitly whether it charges real cards. */
  mode: z.enum(["sandbox", "live"]),
  /** `manual`: only authorize at checkout, an admin captures later. */
  capture: z.enum(["automatic", "manual"]).default("automatic"),
  secretKey: z.string().min(1),
  /** Signing secret of the webhook endpoint (`whsec_...`). */
  webhookSecret: z.string().min(1),
  /** Public origin of the shop; only checkout creation needs it. */
  publicUrl: z.string().min(1).optional(),
  timeoutMs: z.number().int().min(1_000).max(60_000).default(15_000),
})

export type StripeArgs = z.infer<typeof stripeArgs>

export function readArgs(args: Readonly<Record<string, unknown>>): StripeArgs {
  const parsed = stripeArgs.safeParse(args)
  if (!parsed.success) throw new PaymentError("INVALID_INPUT", "invalid Stripe arguments")
  // keys carry their mode (`sk_test_`, `rk_live_`): a sandbox method must never charge real cards
  const live = /^[a-z]+_live_/.test(parsed.data.secretKey)
  if (live !== (parsed.data.mode === "live")) {
    throw new PaymentError("INVALID_INPUT", "Stripe key does not belong to the method's mode")
  }
  return parsed.data
}
