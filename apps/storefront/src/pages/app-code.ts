import { RpcError } from "@openmers/contract/client"
import type { APIRoute } from "astro"
import { createShopApi } from "../lib/api"

const YEAR = "public, max-age=31536000, immutable"

/**
 * `/app-code?app=&view=&v=`: scripts of a view of one of the shop's own apps, for its closed frame. An address
 * with the live version is kept for good; the next version has another one.
 */
export const GET: APIRoute = async ({ url }) => {
  const app = url.searchParams.get("app") ?? ""
  const view = url.searchParams.get("view") ?? ""
  try {
    const code = await createShopApi().apps.code({ app, view })
    const kept = url.searchParams.get("v") === String(code.version)
    return Response.json(code, { headers: { "cache-control": kept ? YEAR : "public, max-age=60" } })
  } catch (error) {
    if (error instanceof RpcError && (error.status ?? 500) < 500)
      return new Response(null, { status: 404 })
    throw error
  }
}
