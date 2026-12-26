import { pageSource } from "@openmers/app-view/page"
import { RpcError } from "@openmers/contract/client"
import type { APIRoute } from "astro"
import { createShopApi } from "../lib/api"

const YEAR = "public, max-age=31536000, immutable"

/**
 * `/app-code?app=&view=&v=`: a view of one of the shop's own apps as one script, for the worker it runs in. An
 * address with the live version is kept for good; the next version has another one.
 */
export const GET: APIRoute = async ({ url }) => {
  const app = url.searchParams.get("app") ?? ""
  const view = url.searchParams.get("view") ?? ""
  try {
    const code = await createShopApi().apps.code({ app, view })
    const kept = url.searchParams.get("v") === String(code.version)
    return new Response(pageSource(code), {
      headers: {
        "cache-control": kept ? YEAR : "no-store",
        "content-type": "text/javascript; charset=utf-8",
        "x-content-type-options": "nosniff",
      },
    })
  } catch (error) {
    if (error instanceof RpcError && (error.status ?? 500) < 500)
      return new Response(null, { status: 404 })
    throw error
  }
}
