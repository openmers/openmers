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

/** Own words of the two documents that show an app's page; the rest follow `adminHeaders`. */
const framePolicy = (media: string): Record<string, string> => ({
  // only this site may load inside, so an app cannot carry data out by moving its frame elsewhere
  "app-frame.html":
    "default-src 'none'; style-src 'self'; font-src 'self'; frame-src 'self'; frame-ancestors 'self'",
  // no origin, no network; the page is evaluated from the text the admin sends
  "app-view.html": `sandbox allow-scripts allow-forms; default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:${media}; font-src 'self' data:; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`,
})

/**
 * Headers of one file under `/admin/`: the app frame's policy, and its scripts readable without an origin.
 * `mediaUrl`: where the shop's images are, when not here.
 */
export function applyAdminFileHeaders(
  relative: string,
  res: ServerResponse,
  mediaUrl?: string,
): void {
  const policy = framePolicy(mediaUrl ? ` ${new URL(mediaUrl).origin}` : "")[
    relative.replace("-shop.html", ".html")
  ]
  if (policy) res.setHeader("Content-Security-Policy", policy)
  if (relative.startsWith("assets/")) res.setHeader("Access-Control-Allow-Origin", "*")
}

/** The script the shop's small apps run in: it loads their code from here and reaches nothing else. */
export const WORKER_POLICY = "default-src 'none'; script-src 'self'"

/** Headers of a file of the storefront. */
export function applyStorefrontFileHeaders(relative: string, res: ServerResponse): void {
  if (/^_astro\/app\.worker[\w.-]*\.js$/.test(relative))
    res.setHeader("Content-Security-Policy", WORKER_POLICY)
}

/** Sets the headers before any `writeHead`, which merges them into every admin response. */
export function applyAdminHeaders(req: IncomingMessage, res: ServerResponse): void {
  for (const [name, value] of Object.entries(adminHeaders(req))) res.setHeader(name, value)
}
