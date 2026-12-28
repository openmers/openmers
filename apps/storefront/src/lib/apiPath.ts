/** The admin and the API's own paths; the same list as `API_PREFIXES` in the Node server's `staticSites.ts`. */
const API_PATH = /^\/(?:admin|api|rpc|hooks|healthz|readyz|uploads|storage|\.well-known)(?:\/|$)/

/** Whether the API Worker answers this path, so that a shop has its admin at `/admin` on Cloudflare too. */
export const isApiPath = (pathname: string): boolean => API_PATH.test(pathname)

/**
 * A file of the admin that is not there (yet, during an update) is answered with the admin's page and
 * the file's cache time of a year. A browser that kept that would have a blank admin from then on.
 */
export function withoutMissingFile(pathname: string, answer: Response): Response {
  const isPage = answer.headers.get("content-type")?.startsWith("text/html")
  if (!pathname.startsWith("/admin/assets/") || !isPage) return answer
  return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } })
}
