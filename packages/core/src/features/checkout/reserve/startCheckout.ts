import { sql } from "drizzle-orm"
import { errorReason } from "../../../lib/errorReason"
import { type Platform, sqlStatement } from "../../../platform"
// direct file imports: the payments index re-exports the webhook, which imports checkout
import type { CheckoutStart, CheckoutTarget } from "../../payments/port/paymentHandler"
import type { PaymentMethod } from "../../payments/registry/paymentMethods"
import { releaseReservation } from "../release/releaseReservation"

/**
 * Opens the provider checkout for a reservation just created for `target.publicId`.
 * - `createCheckout` throws: the hold is released as `failed` and the original error rethrown.
 *   Even a timeout that left a session live at the provider is safe to release: its payment page
 *   (URL / token) only exists in the lost response, so the shopper can never pay on it.
 * - A returned provider session is kept in the snapshot (no column for it), so reconciliation
 *   can look it up by the provider's own reference and expiry.
 */
export async function startCheckout(
  ctx: { platform: Pick<Platform, "atomic" | "batch">; now: number },
  method: Pick<PaymentMethod, "handler" | "args">,
  target: CheckoutTarget,
): Promise<CheckoutStart> {
  let start: CheckoutStart
  try {
    start = await method.handler.createCheckout({ now: ctx.now }, target, method.args)
  } catch (error) {
    try {
      await releaseReservation(ctx, { reservationPublicId: target.publicId, status: "failed" })
    } catch (releaseError) {
      console.warn(
        `[checkout.start] could not release ${target.publicId}: ${errorReason(releaseError)}`,
      )
    }
    throw error
  }
  if (start.session) {
    await ctx.platform.atomic([
      sqlStatement(sql`UPDATE "checkout_reservations"
        SET "snapshot" = json_set("snapshot", '$.providerSession', json(${JSON.stringify(start.session)}))
        WHERE "public_id" = ${target.publicId}`),
    ])
  }
  return start
}
