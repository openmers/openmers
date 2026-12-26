import type { IncomingMessage, ServerResponse } from "node:http"
import { extname, join } from "node:path"
import { pathToFileURL } from "node:url"
import {
  applyAdminFileHeaders,
  applyAdminHeaders,
  applyStorefrontFileHeaders,
} from "./adminHeaders"
import { notFound, resolveInside, sendFile, serverError } from "./staticFiles"

/**
 * Single-process static hosting for the Node entry (`04-isletme/01-self-host`): the admin build under
 * `/admin` (SPA fallback), the storefront elsewhere; API prefixes stay with Hono (`handles()`).
 */

/** Paths owned by the Hono app; never served from a site directory. */
const API_PREFIXES = [
  "/api",
  "/rpc",
  "/hooks",
  "/healthz",
  "/readyz",
  "/uploads",
  "/storage",
  "/.well-known",
]

export type StaticSiteOptions = {
  /** Admin SPA build (`OPENMERS_ADMIN_DIR`); unset = disabled. */
  adminDir?: string
  /** Storefront build (`OPENMERS_STOREFRONT_DIR`); unset = disabled. */
  storefrontDir?: string
  /** Where images are served from, when not from here (`OPENMERS_MEDIA_URL`). */
  mediaUrl?: string
}

export type StaticSites = {
  /** True when this URL is not an API path and a site may answer it. */
  handles(url: string): boolean
  /** Serves the request; resolves `false` only when the caller must fall back to Hono. */
  handle(req: IncomingMessage, res: ServerResponse): Promise<boolean>
}

type StorefrontHandler = (req: IncomingMessage, res: ServerResponse, next?: () => void) => unknown

const handlers = new Map<string, Promise<StorefrontHandler>>()

/** `true` for `/api/...`, `/rpc/...` and the other Hono-owned prefixes. */
export function isApiPath(pathname: string): boolean {
  return API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

function decodePath(url: string): string | null {
  const raw = url.split("?")[0]?.split("#")[0] ?? "/"
  try {
    return decodeURIComponent(raw)
  } catch {
    return null
  }
}

async function serveAdmin(
  root: string,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  mediaUrl?: string,
): Promise<void> {
  applyAdminHeaders(req, res)
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { allow: "GET, HEAD" })
    res.end()
    return
  }
  // `/admin` and `/admin/` are the shell; deeper paths are files first, then SPA routes.
  const requested = pathname.slice("/admin".length).replace(/^\/+/, "")
  // the frame of small apps goes by the address Cloudflare gives these files, which spares it a redirect
  const isFrame = /^app-(frame|view)(-shop)?$/.test(requested)
  const relative = isFrame
    ? `${requested}.html`
    : requested === "" || requested.endsWith("/")
      ? `${requested}index.html`
      : requested
  const file = resolveInside(root, relative)
  if (!file) {
    notFound(res)
    return
  }
  applyAdminFileHeaders(relative, res, mediaUrl)
  if (await sendFile(file, relative, req, res)) return
  // A missing file with an extension is a real 404; a route-shaped path gets the SPA shell.
  if (extname(requested) !== "") {
    notFound(res)
    return
  }
  const index = resolveInside(root, "index.html")
  if (!index || !(await sendFile(index, "index.html", req, res))) notFound(res)
}

async function serveStorefrontClient(
  root: string,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
): Promise<boolean> {
  if (req.method !== "GET" && req.method !== "HEAD") return false
  const relative = pathname.replace(/^\/+/, "")
  const file = resolveInside(join(root, "client"), relative)
  if (!file) {
    notFound(res)
    return true
  }
  applyStorefrontFileHeaders(relative, res)
  return sendFile(file, relative, req, res)
}

function loadStorefront(root: string): Promise<StorefrontHandler> {
  const cached = handlers.get(root)
  if (cached) return cached
  // Never let the standalone adapter open a second listener on top of this process.
  process.env.ASTRO_NODE_AUTOSTART = "disabled"
  // The storefront's API client reads this once, when its module is first imported.
  process.env.OPENMERS_API_ORIGIN ??= `http://127.0.0.1:${process.env.PORT ?? "3000"}`
  const entry = pathToFileURL(join(root, "server", "entry.mjs")).href
  const loaded = import(entry).then((module: { handler?: StorefrontHandler }) => {
    if (typeof module.handler !== "function") {
      throw new Error("storefront build has no `handler` export; use the @astrojs/node adapter")
    }
    return module.handler
  })
  handlers.set(root, loaded)
  return loaded
}

async function renderStorefront(
  root: string,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    const handler = await loadStorefront(root)
    await handler(req, res, () => notFound(res))
    if (!res.writableEnded && !res.headersSent) notFound(res)
  } catch (error) {
    serverError(res, error)
  }
}

/**
 * Builds the fallback used by the Node entry. Returns `undefined` when neither directory is set, so
 * the process stays API-only (tests, `--worker`, or a deploy that serves sites elsewhere).
 */
export function createStaticSites(options: StaticSiteOptions): StaticSites | undefined {
  const { adminDir, storefrontDir, mediaUrl } = options
  if (!adminDir && !storefrontDir) return undefined

  return {
    handles(url) {
      const pathname = decodePath(url)
      return pathname !== null && !isApiPath(pathname)
    },
    async handle(req, res) {
      const pathname = decodePath(req.url ?? "/")
      if (pathname === null) {
        notFound(res)
        return true
      }
      if (isApiPath(pathname)) return false
      if (adminDir && (pathname === "/admin" || pathname.startsWith("/admin/"))) {
        await serveAdmin(adminDir, req, res, pathname, mediaUrl)
        return true
      }
      if (!storefrontDir) {
        notFound(res)
        return true
      }
      if (await serveStorefrontClient(storefrontDir, req, res, pathname)) return true
      await renderStorefront(storefrontDir, req, res)
      return true
    },
  }
}
