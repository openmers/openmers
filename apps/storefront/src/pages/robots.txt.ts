import type { APIRoute } from "astro"
import { getChannelInfo } from "../lib/api"
import { disallowedPaths, robotsTxt } from "../lib/robots"
import { siteOrigin } from "../lib/siteOrigin"

/** Per-domain robots.txt; the sitemap URL uses the request origin, the disallow list the channel. */
export const GET: APIRoute = async ({ request }) =>
  new Response(robotsTxt(siteOrigin(request), disallowedPaths(await getChannelInfo())), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=600",
    },
  })
