import { type OrderSummary, type OrderView, orderImageLinks, type Platform } from "@openmers/core"

/** Core order read → contract shape (`publicId` → `id`; no internal ids). */
export function orderSummary({ publicId, ...rest }: OrderSummary) {
  return { id: publicId, ...rest }
}

/** Each line carries short-lived signed links to its personalization images (`images`). */
export async function orderView(
  ctx: { platform: Pick<Platform, "batch" | "storage">; now: number },
  order: OrderView,
) {
  const links = await orderImageLinks(ctx, order)
  const { publicId, lines, payments, fulfillments, company, paymentTermsDays, ...rest } = order
  return {
    id: publicId,
    ...rest,
    paymentTermsDays,
    paymentMethod: order.paymentMethod ?? null,
    info: order.info ?? [],
    company: company ? { id: company.publicId, name: company.name } : null,
    lines: lines.map(({ publicId: id, ...l }) => ({ id, ...l, images: links.get(id) ?? {} })),
    payments: payments.map(({ publicId: id, ...p }) => ({ id, ...p })),
    fulfillments,
  }
}
