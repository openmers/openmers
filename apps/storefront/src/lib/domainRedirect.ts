import { apiFetch } from "./apiFetch"

const origin = process.env.OPENMERS_API_ORIGIN ?? "http://localhost:3000"
const CACHE_TTL_MS = 10_000
const cache = new Map<string, { at: number; location: string | null }>()

/**
 * Builds the visitor redirect from the API's canonical-domain `Location`: the target host comes from
 * the configured channel domains, while the visitor keeps the path and query they asked for. A
 * same-host or non-HTTP location is refused so a misconfiguration cannot create a loop.
 */
export function redirectTarget(requestUrl: string, location: string | null): string | null {
  if (!location) return null
  let current: URL
  let target: URL
  try {
    current = new URL(requestUrl)
    target = new URL(location)
  } catch {
    return null
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") return null
  if (!target.host || target.host === current.host) return null
  current.protocol = target.protocol
  current.host = target.host
  return current.toString()
}

async function probe(
  host: string,
  protocol: string,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  try {
    const response = await fetchImpl(`${origin}/api/catalog/channel-info`, {
      method: "GET",
      redirect: "manual",
      headers: {
        "x-openmers-host": host,
        "x-forwarded-proto": protocol.replace(":", ""),
      },
    })
    return response.status === 301 ? response.headers.get("location") : null
  } catch {
    return null
  }
}

/**
 * Canonical-domain redirect for one visitor request, or `null` when the host serves the channel.
 * The probe asks the API rather than trusting the Host header to pick a target, and never follows
 * the 301 itself, so the SSR client cannot enter a redirect loop.
 */
export async function primaryLocation(
  request: Request,
  fetchImpl: typeof fetch = apiFetch,
): Promise<string | null> {
  const current = new URL(request.url)
  const host = request.headers.get("host") ?? current.host
  const now = Date.now()
  const cached = cache.get(host)
  let location = cached?.location ?? null
  if (!cached || now - cached.at >= CACHE_TTL_MS) {
    location = await probe(host, current.protocol, fetchImpl)
    // The key is a client-sent header, so the map is bounded.
    if (cache.size >= 500) cache.clear()
    cache.set(host, { at: now, location })
  }
  return redirectTarget(current.toString(), location)
}
