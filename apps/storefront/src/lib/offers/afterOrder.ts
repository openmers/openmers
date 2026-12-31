import type { ShopClient, ShopVisitor } from "../api"
import { checkoutPath as checkoutPagePath } from "../checkoutRoutes"
import { copyResponseCookies } from "../visitor"

/** What the order's page shows of it. */
export type AfterProps = { after: AfterState | null; checkoutPath: string }

export type AfterState = Awaited<ReturnType<ShopClient["offers"]["after"]>> & { failed?: boolean }

/**
 * What is offered on the page of an order. A posted answer is given first; once nothing is left to
 * answer, what was taken is paid for.
 */
export async function afterOrder(
  api: ShopClient,
  visitor: ShopVisitor,
  order: { token: string } | { orderId: string },
  form: FormData | null,
  place: { lang: string; defaultLang: string },
): Promise<{ response: Response } | AfterProps> {
  const checkoutPath = checkoutPagePath(place.lang, place.defaultLang)
  let failed = false
  if (form) {
    const text = (name: string) => String(form.get(name) ?? "")
    const variant = form.get("take") === "1" ? text("variant") : undefined
    try {
      const input = { ...order, id: text("offer"), step: Number(text("step")), variant }
      const state = await api.offers.answer(input)
      if (state.item || state.accepted === 0) return { after: state, checkoutPath }
      const headers = new Headers({ location: checkoutPath, "cache-control": "no-store" })
      copyResponseCookies(visitor, headers)
      return { response: new Response(null, { status: 303, headers }) }
    } catch {
      failed = true
    }
  }
  // the order itself matters more than what is offered beside it
  const state = await api.offers.after(order).catch(() => null)
  return { after: state && { ...state, failed }, checkoutPath }
}
