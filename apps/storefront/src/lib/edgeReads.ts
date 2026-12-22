/** The parts of the Workers Cache API and request lifetime this needs; injected so tests can fake them. */
export type EdgeReads = {
  cache: {
    match(request: Request): Promise<Response | undefined>
    put(request: Request, response: Response): Promise<void>
  }
  fetchApi: (request: Request) => Promise<Response>
  waitUntil: (promise: Promise<unknown>) => void
}

/** Tells the API not to answer from its own cache: that copy has lost its tags and could not be purged. */
const FRONT_CACHE_HEADER = "x-openmers-front-cache"

/** Everything the API picks a shared answer by, besides the URL. */
const SEGMENT_HEADERS = [
  "x-openmers-host",
  "x-openmers-channel",
  "x-openmers-lang",
  "x-openmers-currency",
]

/** Address of the shared copy, or null for a request whose answer may be personal. */
function sharedKey(request: Request): Request | null {
  const url = new URL(request.url)
  if (request.method !== "GET" || !url.pathname.startsWith("/api/catalog/")) return null
  if (request.headers.has("authorization")) return null
  if (/(?:^|;\s*)om_[sa]=/.test(request.headers.get("cookie") ?? "")) return null
  const segment = SEGMENT_HEADERS.map((name) => request.headers.get(name) ?? "")
  // Under the shop's own address, so a purge of its Cloudflare zone reaches the copy.
  const host = request.headers.get("x-openmers-host")
  if (host) url.host = host
  url.searchParams.set("om_front", JSON.stringify(segment))
  return new Request(url)
}

/**
 * Keeps the API's public catalog answers in the visitor's own data center, because the API Worker runs
 * near the database. The API decides what is public and tags it, so the same purge clears both places.
 */
export function edgeReads({ cache, fetchApi, waitUntil }: EdgeReads) {
  return async (request: Request): Promise<Response> => {
    const key = sharedKey(request)
    if (!key) return fetchApi(request)
    const stored = await cache.match(key).catch(() => undefined)
    if (stored) return stored
    const fresh = new Request(request)
    fresh.headers.set(FRONT_CACHE_HEADER, "1")
    let response = await fetchApi(fresh.clone())
    // A read can be asked twice; the platform answers 503 when it stops a Worker over its limits.
    if (response.status >= 500) response = await fetchApi(fresh)
    if (
      response.status === 200 &&
      response.headers.get("cache-control")?.startsWith("public") &&
      !response.headers.has("set-cookie")
    ) {
      waitUntil(
        cache.put(key, response.clone()).catch((error) => console.warn("front cache", error)),
      )
    }
    return response
  }
}
