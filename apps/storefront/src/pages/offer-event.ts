import type { APIRoute } from "astro"
import { createShopApi } from "../lib/api"
import { offerEventFrom } from "../lib/offers/offerEvents"
import { visitorFrom } from "../lib/visitor"

/** `POST /offer-event`: a sales tool was seen, clicked or closed. A missed count hurts nobody. */
export const POST: APIRoute = async (context) => {
  const told = offerEventFrom(await context.request.json().catch(() => null))
  if (told) {
    await createShopApi(undefined, visitorFrom(context))
      .offers.record(told)
      .catch(() => undefined)
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } })
}
