import { createShopApi, getChannelInfo } from "./api"
import {
  type UnsubscribePageContext,
  unsubscribeToken,
  unsubscribeTokenFromForm,
} from "./unsubscribePage"

// `/confirm-email?token=...`, the link of a confirmation mail. JS-free: a GET shows one button, so a
// mail scanner that opens links confirms nothing, and its POST applies the token.

const PATH = "/confirm-email"

export type ConfirmEmailProps = {
  lang: string
  defaultLang: string
  canonicalPath: string
  token: string
  /** `null` until the button is pressed. */
  confirmed: boolean | null
}

export async function handleConfirmEmailPage(
  Astro: UnsubscribePageContext,
): Promise<{ response: Response } | { props: ConfirmEmailProps }> {
  const info = await getChannelInfo()
  Astro.response.headers.set("cache-control", "no-store")
  Astro.response.headers.set("referrer-policy", "same-origin")

  if (Astro.request.method === "POST") {
    const token = unsubscribeTokenFromForm(await Astro.request.formData(), Astro.url)
    const { ok } = token
      ? await createShopApi(info.defaultLang).account.consent.confirm({ token })
      : { ok: false }
    const headers = {
      location: `${PATH}?status=${ok ? "done" : "expired"}`,
      "cache-control": "no-store",
      "referrer-policy": "same-origin",
    }
    return { response: new Response(null, { status: 303, headers }) }
  }

  const status = Astro.url.searchParams.get("status")
  return {
    props: {
      lang: info.defaultLang,
      defaultLang: info.defaultLang,
      canonicalPath: PATH,
      token: unsubscribeToken(Astro.url),
      confirmed: status === "done" ? true : status === "expired" ? false : null,
    },
  }
}
