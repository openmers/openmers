import type { APIRoute } from "astro"
import { createShopApi, getChannelInfo } from "../lib/api"
import { loadLlmsTxt } from "../lib/llmsTxt"
import { siteOrigin } from "../lib/siteOrigin"

/** `/llms.txt`: public storefront discovery for agents; the request host selects the channel. */
export const GET: APIRoute = async ({ request }) => {
  const info = await getChannelInfo()
  const body = await loadLlmsTxt(
    createShopApi(info.defaultLang),
    info,
    siteOrigin(request),
    new URL(siteOrigin(request)).host,
  )
  return new Response(body, {
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=600",
    },
  })
}
