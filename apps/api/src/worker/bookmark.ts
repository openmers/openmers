// D1 read-session bookmark carried between requests of one client (read-your-writes).
export const BOOKMARK_HEADER = "x-d1-bookmark"
export const BOOKMARK_COOKIE = "om_bm"

export function readBookmark(request: Request): string | undefined {
  const header = request.headers.get(BOOKMARK_HEADER)
  if (header) return header
  const cookies = request.headers.get("cookie")
  if (!cookies) return undefined
  for (const part of cookies.split(";")) {
    const [name, ...rest] = part.trim().split("=")
    if (name !== BOOKMARK_COOKIE) continue
    try {
      return decodeURIComponent(rest.join("="))
    } catch {
      return undefined
    }
  }
  return undefined
}

function bookmarkCookie(bookmark: string, request: Request): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : ""
  return `${BOOKMARK_COOKIE}=${encodeURIComponent(bookmark)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=300${secure}`
}

/**
 * Hands the read-session bookmark to the next request as both a header and a cookie. A shared answer
 * gets neither: it holds nothing of this client, and a cookie would keep it out of every cache.
 */
export function withBookmark(
  response: Response,
  bookmark: string | undefined,
  request: Request,
): Response {
  if (!bookmark || response.headers.get("cache-control")?.startsWith("public")) return response
  const headers = new Headers(response.headers)
  headers.set(BOOKMARK_HEADER, bookmark)
  headers.append("set-cookie", bookmarkCookie(bookmark, request))
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}
