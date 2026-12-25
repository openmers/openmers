import type { ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { cachedStore } from "./catalog"
import { AppPage, MessagePage, StorePage } from "./pages"
import { createPublish, type PublishConfig } from "./publish"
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
export function createStore(load: typeof fetch, config: PublishConfig | null = null) {
  const store = cachedStore(load)
  const publish = createPublish(config, load, (body, status) => {
    const answer = page(body, status)
    // it shows one person's repositories
    answer.headers.set("cache-control", "no-store")
    return answer
  })
  return async (request: Request, now: number): Promise<Response> => {
    const url = new URL(request.url)
    const parts = url.pathname.split("/").filter(Boolean)
    const lang: Lang = parts[0] === "tr" ? "tr" : "en"
    const [first = "", ...rest] = lang === "tr" ? parts.slice(1) : parts
    const publishing = first === "publish"
    if (!publishing && request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } })
    }
    const data = url.pathname.endsWith(".json")
    const entries = await store(now).catch((error) => {
      console.error("no list", error)
      return null
    })
    if (!entries) {
      if (data) return Response.json({ error: "UNAVAILABLE" }, { status: 503 })
      return page(<MessagePage lang={lang} text={WORDS[lang].down} />, 503)
    }
    if (publishing) {
      return publish({ request, lang, path: rest, now, apps: entries.map(({ app }) => app) })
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
    if (!first) {
      const apps = entries.map(({ app }) => app).filter(({ withdrawn }) => !withdrawn)
      const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100)
      return page(<StorePage apps={apps} lang={lang} q={q} />)
    }
    const app = entries.find((entry) => entry.app.key === first)?.app
    if (!app || rest.length > 0) {
      return page(<MessagePage lang={lang} text={WORDS[lang].missing} />, 404)
    }
    return page(<AppPage app={app} lang={lang} />)
  }
}

/** Secrets of the Worker; without them the store works and only sending apps is off. */
type Env = Partial<
  Record<
    | "GITHUB_CLIENT_ID"
    | "GITHUB_CLIENT_SECRET"
    | "GITHUB_APP_SLUG"
    | "BOT_APP_ID"
    | "BOT_PRIVATE_KEY"
    | "SESSION_SECRET",
    string
  >
>

function configOf(env: Env): PublishConfig | null {
  const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, GITHUB_APP_SLUG } = env
  const { BOT_APP_ID, BOT_PRIVATE_KEY, SESSION_SECRET } = env
  if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET || !GITHUB_APP_SLUG) return null
  if (!BOT_APP_ID || !BOT_PRIVATE_KEY || !SESSION_SECRET) return null
  return {
    clientId: GITHUB_CLIENT_ID,
    clientSecret: GITHUB_CLIENT_SECRET,
    slug: GITHUB_APP_SLUG,
    bot: { appId: BOT_APP_ID, privateKey: BOT_PRIVATE_KEY },
    sessionSecret: SESSION_SECRET,
  }
}

let answer: ReturnType<typeof createStore> | undefined

export default {
  fetch(request: Request, env: Env = {}) {
    answer ??= createStore((...args) => fetch(...args), configOf(env))
    return answer(request, Date.now())
  },
}
