import type { PaymentMethod } from "@openmers/core"

const HOSTED_HOLD_MS = 35 * 60_000
const MANUAL_HOLD_MS = 72 * 3_600_000

/**
 * Local hold: hosted pages get the provider session + tolerance (a webhook or reconciliation
 * releases them); manual methods use their `expiresInHours` argument when set (the sweep
 * releases them).
 */
export function holdMs(method: PaymentMethod): number {
  if (method.handler.kind !== "manual") return HOSTED_HOLD_MS
  const hours = method.args.expiresInHours
  return typeof hours === "number" && hours > 0 ? hours * 3_600_000 : MANUAL_HOLD_MS
}
