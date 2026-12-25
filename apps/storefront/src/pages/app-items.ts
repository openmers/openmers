import { RpcError } from "@openmers/contract/client"
import type { APIRoute } from "astro"
import { createShopApi } from "../lib/api"
import { visitorFrom } from "../lib/visitor"

/** `POST /app-items`: variants as this visitor sees them, for the view of an app. */
export const POST: APIRoute = async (context) => {
  const body = (await context.request.json().catch(() => null)) as Record<string, unknown> | null
  const { variants, lang } = body ?? {}
  try {
    const api = createShopApi(typeof lang === "string" ? lang : undefined, visitorFrom(context))
    const answer = await api.apps.items({ variants: variants as string[] })
    return Response.json(answer.items, { headers: { "cache-control": "no-store" } })
  } catch (error) {
    if (error instanceof RpcError) return new Response(null, { status: error.status })
    throw error
  }
}
