import type { APIRoute } from "astro"
import { createShopApi } from "../../lib/api"

/** `/s/<code>`: a marketing campaign's short link. One that is gone still brings its visitor in. */
export const GET: APIRoute = async ({ params }) => {
  const code = (params.code ?? "").slice(0, 20)
  const { to } = await createShopApi()
    .visits.link({ code })
    .catch(() => ({ to: null }))
  return new Response(null, {
    status: 302,
    headers: { location: to ?? "/", "cache-control": "no-store" },
  })
}
