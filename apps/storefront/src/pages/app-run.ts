import { RpcError } from "@openmers/contract/client"
import type { APIRoute } from "astro"
import { createShopApi } from "../lib/api"
import { visitorFrom } from "../lib/visitor"

const text = (value: unknown) => (typeof value === "string" ? value : "")

/** `POST /app-run`: a function one of the shop's own apps lets visitors run, asked for by its view. */
export const POST: APIRoute = async (context) => {
  const body = (await context.request.json().catch(() => null)) as Record<string, unknown> | null
  const { app, run, input, lang } = body ?? {}
  try {
    const api = createShopApi(text(lang) || undefined, visitorFrom(context))
    const answer = await api.apps.run({ app: text(app), run: text(run), input })
    return Response.json(answer, { headers: { "cache-control": "no-store" } })
  } catch (error) {
    if (error instanceof RpcError) return new Response(null, { status: error.status })
    throw error
  }
}
