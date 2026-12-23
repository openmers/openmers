import { RpcError } from "@openmers/contract/client"
import type { APIRoute } from "astro"
import { createShopApi } from "../lib/api"

/** `/app-code?app=&view=`: scripts of a view of one of the shop's own apps, for its closed frame. */
export const GET: APIRoute = async ({ url }) => {
  const app = url.searchParams.get("app") ?? ""
  const view = url.searchParams.get("view") ?? ""
  try {
    const code = await createShopApi().apps.code({ app, view })
    return Response.json(code, { headers: { "cache-control": "public, max-age=60" } })
  } catch (error) {
    if (error instanceof RpcError && (error.status ?? 500) < 500)
      return new Response(null, { status: 404 })
    throw error
  }
}
