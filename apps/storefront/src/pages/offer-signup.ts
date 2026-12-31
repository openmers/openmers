import type { APIRoute } from "astro"
import { createShopApi } from "../lib/api"
import { signUpFrom } from "../lib/offers/signUpFrom"
import { copyResponseCookies, visitorFrom } from "../lib/visitor"

const json = (body: unknown, status: number, headers = new Headers()) => {
  headers.set("content-type", "application/json")
  headers.set("cache-control", "no-store")
  return new Response(JSON.stringify(body), { status, headers })
}

/** `POST /offer-signup`: an e-mail address left in a pop-up; the answer is what it won. */
export const POST: APIRoute = async (context) => {
  const given = signUpFrom(await context.request.json().catch(() => null))
  if (!given) return json({ ok: false }, 400)
  const visitor = visitorFrom(context)
  const { lang, ...input } = given
  return createShopApi(lang, visitor)
    .offers.signUp(input)
    .then(
      (won) => {
        const headers = new Headers()
        copyResponseCookies(visitor, headers)
        return json(won, 200, headers)
      },
      () => json({ ok: false }, 400),
    )
}
