import { RpcError } from "@openmers/contract"
import { companyTerms, type PaymentMethod, type Platform, type TermsOrder } from "@openmers/core"

/** Refuses to pay later when the order's company may not; an admin decides alone about debt. */
export async function requireTerms(
  context: { platform: Pick<Platform, "batch">; now: number },
  method: Pick<PaymentMethod, "handler">,
  companyId: number | null,
  /** `null`: an admin places it, who may go past an overdue order and the limit. */
  order: TermsOrder | null,
): Promise<void> {
  if (!method.handler.needsTerms) return
  const terms = await companyTerms(context.platform, companyId, context.now, {
    gross: order?.gross ?? 0,
    currency: order?.currency ?? "",
  })
  if (terms.ok) return
  if (!order && (terms.reason === "OVERDUE" || terms.reason === "OVER_LIMIT")) return
  throw new RpcError("INVALID_INPUT", {
    message:
      terms.reason === "OVERDUE"
        ? "the company has an overdue order; pay another way"
        : terms.reason === "OVER_LIMIT"
          ? "the order is over the company's credit limit; pay another way"
          : "paying later needs a company with payment terms",
  })
}
