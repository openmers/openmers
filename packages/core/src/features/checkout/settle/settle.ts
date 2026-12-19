import { affected, type Platform } from "../../../platform"
import type { OrderNumberFormat } from "../../orders"
import { CheckoutError } from "../types"
import { buildSettlement, readState } from "./buildSettlement"
import { checkPayment } from "./checkPayment"
import { recordSecondPayment } from "./duplicatePayment"

export type SettlePayment = {
  amount: number
  currency: string
  /** Provider reference; unique per method (`payments_provider_reference_uq`). */
  reference: string | null
  state: "authorized" | "settled"
  /** Defaults to the reservation's method. */
  methodId?: number
  statementDescriptor?: string | null
}
export type SettleInput = {
  reservationPublicId: string
  /** Omitted for methods that settle without money (cash on delivery, credit terms). */
  payment?: SettlePayment
  /** Guest customer row created by checkout when the snapshot has none. */
  customerId?: number
  /** Defaults to the channel's `default_lang`. */
  lang?: string
  numberFormat?: OrderNumberFormat
}
export type SettleResult = {
  orderPublicId: string
  number: string
  /** `false`: another trigger (webhook, return page, reconcile) settled it first. */
  created: boolean
  stockException: boolean
}
export type SettleCtx = { platform: Pick<Platform, "atomic" | "batch" | "db">; now: number }
/**
 * Settlement (05-sepet §5, 21.9): webhook, return page and reconciliation all call this. One
 * `atomic()`: counter + `INSERT orders … ON CONFLICT(reservation_id) DO NOTHING` carrying a fresh
 * `settlement_token`, both bound to "no order yet and the reservation is in this path's states";
 * every side write (lines, payment, coupon usage, outbox, cart, reservation) is bound to "the
 * order carries my token". A second or concurrent trigger writes nothing and gets the winner's
 * order. A reservation already released goes the late path (`lateSettlement.ts`).
 */
export async function settle(ctx: SettleCtx, input: SettleInput): Promise<SettleResult> {
  let created = false
  for (let attempt = 0; attempt < 3; attempt++) {
    const { reservation, order } = await readState(ctx.platform, input.reservationPublicId)
    if (!reservation) throw new CheckoutError("NOT_FOUND", "reservation not found")
    if (order) {
      // The winner re-reads its own order here; only a later trigger can carry a second payment.
      if (!created) await recordSecondPayment(ctx, reservation, input, order.orderPublicId)
      return { ...order, created }
    }
    await checkPayment(ctx, reservation, input)
    const stmts = await buildSettlement(ctx, reservation, input)
    created = affected(await ctx.platform.atomic(stmts), 1)
  }
  throw new CheckoutError("CONFLICT", "reservation changed during settlement")
}
