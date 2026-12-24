import type { APIRoute } from "astro"
import { createShopApi } from "../lib/api"
import { visitFrom } from "../lib/visit"
import { visitorFrom } from "../lib/visitor"

/** `POST /visit`: a page was opened. The answer is always empty; a missed count hurts nobody. */
export const POST: APIRoute = async (context) => {
  const body = await context.request.json().catch(() => null)
  const visit = visitFrom(body, context.request.headers)
  if (visit) {
    await createShopApi(undefined, visitorFrom(context))
      .visits.record(visit)
      .catch(() => undefined)
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } })
}
