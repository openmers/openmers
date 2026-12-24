import {
  ADMIN_UPLOADS,
  maxBytesOf,
  PRIVATE_ADMIN_UPLOADS,
  PUBLIC_CACHE_CONTROL,
} from "@openmers/core"
import type { Hono } from "hono"
import { type ServedStorage, STORAGE_ROUTE, typeOfKey } from "../platform/storageLinks"
import type { AppEnv } from "./env"
import { apiError } from "./errors"

/** `206` for one `bytes=a-b` piece; `null` for any other form, which then gets the whole file. */
async function readPart(storage: ServedStorage, key: string, range: string) {
  const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(range) ?? []
  if (from === undefined) return null
  const meta = await storage.head(key).catch(() => null)
  if (!meta) return null
  const start = Number(from)
  if (start >= meta.size) {
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${meta.size}` } })
  }
  const end = Math.min(to ? Number(to) : meta.size - 1, meta.size - 1)
  if (end < start) return null
  const body = await storage.getRange(key, start, end)
  const headers: Record<string, string> = {
    "content-length": String(end - start + 1),
    "content-range": `bytes ${start}-${end}/${meta.size}`,
    "accept-ranges": "bytes",
    "x-content-type-options": "nosniff",
    "cache-control": key.startsWith("public/") ? PUBLIC_CACHE_CONTROL : "private, no-store",
  }
  const type = typeOfKey(key)
  if (type) headers["content-type"] = type
  return new Response(body, { status: 206, headers })
}

/**
 * Serves the drivers without their own public address: the local disk and an R2 binding (S3 never
 * comes here): `GET` of `public/` keys is open and
 * cached for a year; private reads and every `PUT` need a valid signed link. Uploads are capped
 * at the largest upload policy; the type is checked on confirm, not here.
 */
export function mountStorage(app: Hono<AppEnv>, storage: ServedStorage, now: () => number) {
  const keyOf = (path: string): string | null => {
    try {
      return decodeURIComponent(path.slice(STORAGE_ROUTE.length))
    } catch {
      return null
    }
  }
  const signed = (
    c: { req: { query(k: string): string | undefined } },
    method: string,
    key: string,
  ) => storage.verify(method, key, c.req.query("expires"), c.req.query("sig"), now())

  app.get(`${STORAGE_ROUTE}*`, async (c) => {
    const key = keyOf(c.req.path)
    if (key === null) return apiError(c, 400, "INVALID_INPUT")
    const isPublic = key.startsWith("public/")
    if (!isPublic && !signed(c, "GET", key)) return apiError(c, 403, "FORBIDDEN")
    const range = c.req.header("range")
    if (range) {
      const part = await readPart(storage, key, range)
      if (part) return part
    }
    const obj = await storage.get(key).catch(() => null)
    if (!obj) return apiError(c, 404, "NOT_FOUND")
    const headers: Record<string, string> = {
      "content-length": String(obj.size),
      "cache-control": isPublic ? PUBLIC_CACHE_CONTROL : "private, no-store",
      "x-content-type-options": "nosniff",
      "accept-ranges": "bytes",
    }
    const type = typeOfKey(key)
    if (type) headers["content-type"] = type
    return new Response(obj.body, { headers })
  })

  app.put(`${STORAGE_ROUTE}*`, async (c) => {
    const key = keyOf(c.req.path)
    if (key === null) return apiError(c, 400, "INVALID_INPUT")
    if (!signed(c, "PUT", key)) return apiError(c, 403, "FORBIDDEN")
    const max = key.startsWith("private/")
      ? PRIVATE_ADMIN_UPLOADS.maxBytes
      : maxBytesOf(ADMIN_UPLOADS, typeOfKey(key) ?? null)
    const length = Number(c.req.header("content-length"))
    if (!Number.isSafeInteger(length) || length > max) return apiError(c, 413, "INVALID_INPUT")
    // Streamed: a 100 MB file must not sit in a Worker's 128 MB. HTTP itself holds the body to its
    // content-length, and R2 needs the untouched request body to know that length.
    await storage.put(key, c.req.raw.body ?? new Uint8Array())
    return c.body(null, 200)
  })
}
