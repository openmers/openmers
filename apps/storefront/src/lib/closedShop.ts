import type { APIContext } from "astro"
import { type ChannelInfo, createShopApi } from "./api"
import { localPath } from "./market"

const COOKIE = "om_pass"
const DAYS_30 = 2_592_000
/** Where the page of a closed shop and its password form live. */
export const CLOSED_PATH = "/store-closed"

export type ClosedShop = {
  message: string
  /** There is a password to ask for. */
  password: boolean
  /** The page the visitor wanted. */
  to: string
  wrong: boolean
}

function passCookie(request: Request): string | null {
  const found = /(?:^|;\s*)om_pass=([A-Za-z0-9_-]{1,200})/.exec(request.headers.get("cookie") ?? "")
  return found?.[1] ?? null
}

/** Pages that belong to an order or an address of someone who was here before. */
export function staysOpen(pathname: string, langs: readonly string[]): boolean {
  const [first = "", ...rest] = pathname.split("/").filter(Boolean)
  const path = (langs.includes(first) ? rest : [first, ...rest]).join("/")
  return /^(order|checkout\/return|unsubscribe|confirm-email|account\/(reset|verify))$/.test(path)
}

const redirect = (location: string, cookie?: string) =>
  new Response(null, {
    status: 303,
    headers: { location, ...(cookie ? { "set-cookie": cookie } : {}) },
  })

/** Checks the typed password and lets the visitor through, or back to the form. */
async function enter(request: Request): Promise<Response> {
  const form = await request.formData()
  const to = localPath(String(form.get("to") ?? "/"))
  const password = String(form.get("password") ?? "").slice(0, 100)
  const { pass } = password ? await createShopApi().lock.open({ password }) : { pass: null }
  if (!pass) return redirect(`${CLOSED_PATH}?wrong=1&to=${encodeURIComponent(to)}`)
  const secure =
    request.url.startsWith("https:") || request.headers.get("x-forwarded-proto") === "https"
  return redirect(
    to,
    `${COOKIE}=${pass}; Path=/; Max-Age=${DAYS_30}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`,
  )
}

/**
 * What a closed shop answers instead of the page; `null` lets the request go on. A page is shown in
 * place, so the address stays; anything else (feeds, forms) gets a plain 503.
 */
export async function closedAnswer(
  context: APIContext,
  info: ChannelInfo | null,
  show: () => Promise<Response>,
): Promise<Response | null> {
  const { request } = context
  const url = new URL(request.url)
  const atForm = url.pathname === CLOSED_PATH
  if (!info?.closed) return atForm ? redirect("/") : null
  if (atForm && request.method === "POST") return enter(request)
  if (staysOpen(url.pathname, info.langs)) return null
  const pass = passCookie(request)
  if (!atForm && pass && (await createShopApi().lock.check({ pass })).ok) return null
  const page = request.method === "GET" && !/\.(xml|txt)$/.test(url.pathname)
  if (!page) {
    return new Response("Store closed", { status: 503, headers: { "content-type": "text/plain" } })
  }
  context.locals.closed = {
    ...info.closed,
    to: localPath(atForm ? (url.searchParams.get("to") ?? "/") : url.pathname + url.search),
    wrong: atForm && url.searchParams.has("wrong"),
  }
  return show()
}
