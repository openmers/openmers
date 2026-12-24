import { RpcError } from "@openmers/contract"
import { companyTerms, type PaymentMethod, type Platform } from "@openmers/core"

/** Refuses to pay later when the order's company may not; an admin may despite an overdue order. */
export async function requireTerms(
  context: { platform: Pick<Platform, "batch">; now: number },
  method: Pick<PaymentMethod, "handler">,
  companyId: number | null,
  by: "buyer" | "admin" = "buyer",
): Promise<void> {
  if (!method.handler.needsTerms) return
  const terms = await companyTerms(context.platform, companyId, context.now)
  if (terms.ok || (by === "admin" && terms.reason === "OVERDUE")) return
  throw new RpcError("INVALID_INPUT", {
    message:
      terms.reason === "OVERDUE"
        ? "the company has an overdue order; pay another way"
        : "paying later needs a company with payment terms",
  })
}
