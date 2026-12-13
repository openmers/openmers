import type { IncomingMessage, ServerResponse } from "node:http"
import { securityHeaders } from "@openmers/core"

/**
 * Security headers for the static admin shell. The admin surface set is reused, but framing is
 * relaxed to the same origin (the chat screen embeds the admin in its Admin tab) and only
 * `frame-ancestors` is kept from the CSP: the built SPA loads images, API calls and the storefront
 * preview from origins only known at build time, so a full policy would break it.
 */
export function adminHeaders(req: IncomingMessage): Record<string, string> {
  const https =
    (req.socket as { encrypted?: boolean }).encrypted === true ||
    req.headers["x-forwarded-proto"] === "https"
  const { "Content-Security-Policy": _csp, ...headers } = securityHeaders({
    surface: "admin",
    https,
  })
  return {
    ...headers,
    "X-Frame-Options": "SAMEORIGIN",
    "Content-Security-Policy": "frame-ancestors 'self'",
  }
}

/** Sets the headers before any `writeHead`, which merges them into every admin response. */
export function applyAdminHeaders(req: IncomingMessage, res: ServerResponse): void {
  for (const [name, value] of Object.entries(adminHeaders(req))) res.setHeader(name, value)
}
