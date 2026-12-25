import { RpcError } from "@openmers/contract/client"
import type { APIRoute } from "astro"
import { createShopApi, getChannelInfo } from "../lib/api"
import { buildPath } from "../lib/routes"
import { copyResponseCookies, visitorFrom } from "../lib/visitor"

type Line = { variant: string; quantity: number }

/** `POST /app-add`: puts items into the visitor's own cart, beside what is in it, for the view of an app. */
export const POST: APIRoute = async (context) => {
  const body = (await context.request.json().catch(() => null)) as Record<string, unknown> | null
  const { langs, defaultLang } = await getChannelInfo()
  const lang = langs.find((known) => known === body?.lang) ?? defaultLang
  const visitor = visitorFrom(context)
  try {
    const { results } = await createShopApi(lang, visitor).cart.addLines({
      lines: body?.lines as Line[],
    })
    const headers = new Headers({ "cache-control": "no-store" })
    copyResponseCookies(visitor, headers)
    const refused = results.filter(({ status }) => status !== "added")
    return Response.json(
      {
        added: results.length - refused.length,
        refused: refused.map(({ variant }) => variant),
        cart: buildPath({ lang, section: "cart" }, defaultLang),
      },
      { headers },
    )
  } catch (error) {
    if (error instanceof RpcError) return new Response(null, { status: error.status })
    throw error
  }
}
