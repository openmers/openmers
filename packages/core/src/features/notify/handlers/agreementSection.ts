import type { Platform } from "../../../platform"
import { ensureAgreement } from "../../documents"
import { htmlToText } from "./message"

/**
 * The sales agreement under the order confirmation: consumer law in many countries wants the buyer to
 * get it in a form they can keep, and a link to the shop is not that.
 */
export async function agreementSection(
  ctx: { platform: Platform; now: number },
  type: string,
  data: unknown,
): Promise<{ html: string; text: string } | null> {
  if (type !== "order_placed" && type !== "payment_pending") return null
  const { order, accountOrder } = data as { order?: string; accountOrder?: string }
  const id = order ?? accountOrder
  const agreement = id ? await ensureAgreement(ctx, id) : null
  if (!agreement) return null
  const body = /<body>([\s\S]*)<\/body>/i.exec(agreement.html)?.[1] ?? ""
  return { html: `<hr>${body}`, text: `\n\n---\n\n${htmlToText(body)}` }
}
