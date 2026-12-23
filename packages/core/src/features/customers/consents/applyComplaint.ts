import type { CustomersCtx } from "../types"
import {
  customerConsent,
  customerIdByEmail,
  recordConsent,
  tryNormalizeEmail,
} from "./recordConsent"

/**
 * The recipient called a mail spam: a granted marketing consent ends, as with the unsubscribe link.
 * Order mail goes on. `false` when there was nothing to end.
 */
export async function applyComplaint(
  ctx: CustomersCtx,
  email: string,
  reason: string,
): Promise<boolean> {
  const normalized = tryNormalizeEmail(email)
  const customerId = normalized && (await customerIdByEmail(ctx.platform, normalized))
  if (!customerId) return false
  if (!(await customerConsent(ctx.platform, customerId))?.granted) return false
  await recordConsent(ctx, { customerId, granted: false, source: "unsubscribe", reason })
  return true
}
