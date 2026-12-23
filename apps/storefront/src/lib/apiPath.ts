/** The admin and the API's own paths; the same list as `API_PREFIXES` in the Node server's `staticSites.ts`. */
const API_PATH = /^\/(?:admin|api|rpc|hooks|healthz|readyz|uploads|storage|\.well-known)(?:\/|$)/

/** Whether the API Worker answers this path, so that a shop has its admin at `/admin` on Cloudflare too. */
export const isApiPath = (pathname: string): boolean => API_PATH.test(pathname)
