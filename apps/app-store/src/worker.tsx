import type { ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { cachedStore } from "./catalog"
import { AppPage, MessagePage, StorePage } from "./pages"
import { type Lang, WORDS } from "./words"

const HEADERS = {
  "cache-control": "public, max-age=300",
  "x-content-type-options": "nosniff",
}
const PAGE_HEADERS = {
  ...HEADERS,
  "content-type": "text/html; charset=utf-8",
  "content-security-policy":
    "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "referrer-policy": "strict-origin-when-cross-origin",
}

const page = (body: ReactElement, status = 200) =>
  new Response(`<!doctype html>${renderToStaticMarkup(body)}`, {
    status,
    headers: status === 200 ? PAGE_HEADERS : { ...PAGE_HEADERS, "cache-control": "no-store" },
  })
const missing = () => Response.json({ error: "NOT_FOUND" }, { status: 404 })

/** `/index.json` and `/files/<key>/<digest>.json` for shops, everything else for people. */
export function createStore(load: typeof fetch) {
  const store = cachedStore(load)
  return async (request: Request, now: number): Promise<Response> => {
    const url = new URL(request.url)
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } })
    }
    const [first = "", ...rest] = url.pathname.split("/").filter(Boolean)
    const lang: Lang = first === "tr" ? "tr" : "en"
    const data = url.pathname.endsWith(".json")
    const entries = await store(now).catch((error) => {
      console.error("no list", error)
      return null
    })
    if (!entries) {
      if (data) return Response.json({ error: "UNAVAILABLE" }, { status: 503 })
      return page(<MessagePage lang={lang} text={WORDS[lang].down} />, 503)
    }
    if (data) {
      if (url.pathname === "/index.json") {
        return Response.json({ apps: entries.map(({ app }) => app) }, { headers: HEADERS })
      }
      const [, key, digest] =
        /^\/files\/([a-z0-9-]+)\/([0-9a-f]{64})\.json$/.exec(url.pathname) ?? []
      const entry = entries.find(({ app }) => app.key === key && app.digest === digest)
      if (!entry || entry.app.withdrawn) return missing()
      return Response.json({ files: entry.files }, { headers: HEADERS })
    }
    const [key, ...more] = lang === "tr" ? rest : [first, ...rest].filter(Boolean)
    if (!key) {
      const apps = entries.map(({ app }) => app).filter(({ withdrawn }) => !withdrawn)
      const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100)
      return page(<StorePage apps={apps} lang={lang} q={q} />)
    }
    const app = entries.find((entry) => entry.app.key === key)?.app
    if (!app || more.length > 0) {
      return page(<MessagePage lang={lang} text={WORDS[lang].missing} />, 404)
    }
    return page(<AppPage app={app} lang={lang} />)
  }
}

const answer = createStore((...args) => fetch(...args))

export default { fetch: (request: Request) => answer(request, Date.now()) }
