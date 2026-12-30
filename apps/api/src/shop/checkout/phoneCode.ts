import { RpcError } from "@openmers/contract"
import { confirmPhone, type PaymentMethod } from "@openmers/core"
import { smsReady } from "../../admin/storeApps/sms"
import type { ApiContext } from "../../rpc/base"

/** Refusals by the answer of `confirmPhone`; the storefront tells them apart by these words. */
const REFUSED = {
  sent: "phone code sent",
  wrong: "phone code wrong",
  limit: "phone code limit reached",
} as const

/**
 * Cash on delivery with `phoneCode: "sms"`: the order waits until the buyer typed the code sent to the
 * phone of the delivery address. A shop that lost its SMS provider keeps selling without it.
 */
export async function requireConfirmedPhone(
  context: Pick<ApiContext, "ctx" | "notify">,
  method: PaymentMethod,
  cart: { publicId: string; shippingAddress: Record<string, unknown> | null },
  code: string | undefined,
): Promise<void> {
  if (method.args.phoneCode !== "sms" || !cart.shippingAddress) return
  if (!(await smsReady({ platform: context.ctx.platform, notify: context.notify }))) return
  const phone = cart.shippingAddress.phone
  if (typeof phone !== "string" || !phone.startsWith("+")) {
    throw new RpcError("INVALID_INPUT", { message: "required checkout field missing: phone" })
  }
  const answer = await confirmPhone(context.ctx, { cartPublicId: cart.publicId, phone, code })
  if (answer !== "confirmed") throw new RpcError("INVALID_INPUT", { message: REFUSED[answer] })
}
