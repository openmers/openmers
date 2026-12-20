import type { APIRoute } from "astro"
import { getChannelInfo } from "../lib/api"
import { disallowedPaths, robotsTxt } from "../lib/robots"

/** Per-domain robots.txt; the sitemap URL uses the request origin, the disallow list the channel. */
export const GET: APIRoute = async ({ url }) =>
  new Response(robotsTxt(url.origin, disallowedPaths(await getChannelInfo())), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=600",
    },
  })
