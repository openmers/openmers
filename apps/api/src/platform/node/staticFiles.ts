import { readFile, stat } from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import { extname, resolve, sep } from "node:path"
import { logError } from "@openmers/core"

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
}

/** Lexical containment check: encoded `..` segments and NUL bytes stay outside the root. */
export function resolveInside(root: string, relative: string): string | null {
  if (relative.includes("\0")) return null
  const base = resolve(root)
  const file = resolve(base, relative)
  return file === base || file.startsWith(base + sep) ? file : null
}

function cacheControl(relative: string): string {
  const immutable = relative.startsWith("assets/") || relative.startsWith("_astro/")
  if (immutable) return "public, max-age=31536000, immutable"
  // the same words as in `scripts/app-frame.mjs`: visitors of the shop load these on every page with an app
  return /^app-(frame|view)(-shop)?\.html$/.test(relative) ? "public, max-age=600" : "no-cache"
}

export async function sendFile(
  file: string,
  relative: string,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<boolean> {
  let info: Awaited<ReturnType<typeof stat>>
  try {
    info = await stat(file)
  } catch {
    return false
  }
  if (!info.isFile()) return false
  let body: Buffer
  try {
    body = await readFile(file)
  } catch {
    return false
  }
  res.writeHead(200, {
    "content-type": CONTENT_TYPES[extname(relative).toLowerCase()] ?? "application/octet-stream",
    "cache-control": cacheControl(relative),
    "content-length": String(body.byteLength),
    "x-content-type-options": "nosniff",
  })
  res.end(req.method === "HEAD" ? undefined : body)
  return true
}

export function notFound(res: ServerResponse): void {
  if (res.headersSent) {
    if (!res.writableEnded) res.end()
    return
  }
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-cache" })
  res.end("Not found")
}

export function serverError(res: ServerResponse, error: unknown): void {
  logError("static site error", error)
  if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain; charset=utf-8" })
  if (!res.writableEnded) res.end("Internal error")
}
