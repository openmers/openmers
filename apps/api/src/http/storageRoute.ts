import { ADMIN_UPLOADS, PRIVATE_ADMIN_UPLOADS, PUBLIC_CACHE_CONTROL } from "@openmers/core"
import type { Hono } from "hono"
import { type ServedStorage, STORAGE_ROUTE, typeOfKey } from "../platform/storageLinks"
import type { AppEnv } from "./env"
import { apiError } from "./errors"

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
    const obj = await storage.get(key).catch(() => null)
    if (!obj) return apiError(c, 404, "NOT_FOUND")
    const headers: Record<string, string> = {
      "content-length": String(obj.size),
      "cache-control": isPublic ? PUBLIC_CACHE_CONTROL : "private, no-store",
      "x-content-type-options": "nosniff",
    }
    const type = typeOfKey(key)
    if (type) headers["content-type"] = type
    return new Response(obj.body, { headers })
  })

  app.put(`${STORAGE_ROUTE}*`, async (c) => {
    const key = keyOf(c.req.path)
    if (key === null) return apiError(c, 400, "INVALID_INPUT")
    if (!signed(c, "PUT", key)) return apiError(c, 403, "FORBIDDEN")
    const max = key.startsWith("private/") ? PRIVATE_ADMIN_UPLOADS.maxBytes : ADMIN_UPLOADS.maxBytes
    const length = Number(c.req.header("content-length"))
    if (!Number.isSafeInteger(length) || length > max) return apiError(c, 413, "INVALID_INPUT")
    // shortcut: buffered in memory (a Worker has 128 MB); large files on Workers want the S3 keys
    const body = new Uint8Array(await c.req.arrayBuffer())
    if (body.byteLength > max) return apiError(c, 413, "INVALID_INPUT")
    await storage.put(key, body)
    return c.body(null, 200)
  })
}
