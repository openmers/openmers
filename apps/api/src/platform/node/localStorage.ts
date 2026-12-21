import { createReadStream } from "node:fs"
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { Readable } from "node:stream"
import type { StorageBody } from "@openmers/core"
import { isSafeKey, type ServedStorage, storageLinks, typeOfKey } from "../storageLinks"

export type LocalStorageOptions = {
  /** Root folder, e.g. `data/uploads` (outside Litestream; back it up separately). */
  dir: string
  /** Origin the API is reached at; objects are served from `<baseUrl>/storage/<key>`. */
  baseUrl: string
  /** HMAC key of signed links. */
  secret: string
}

async function toBuffer(body: StorageBody): Promise<Uint8Array> {
  if (typeof body === "string") return Buffer.from(body)
  if (body instanceof ArrayBuffer) return new Uint8Array(body)
  if (body instanceof Uint8Array) return body
  return new Uint8Array(await new Response(body).arrayBuffer())
}

/** Local disk driver (development and small VPS; 12-medya `local`). Node only. */
export function localStorage(opts: LocalStorageOptions): ServedStorage {
  const pathOf = (key: string) => {
    if (!isSafeKey(key)) throw new Error(`invalid storage key: ${key}`)
    return join(opts.dir, key)
  }
  const meta = async (key: string) => {
    const s = await stat(pathOf(key)).catch(() => null)
    if (!s?.isFile()) return null
    return { size: s.size, contentType: typeOfKey(key) }
  }

  return {
    async put(key, body) {
      const path = pathOf(key)
      await mkdir(dirname(path), { recursive: true })
      // temp + rename: a reader never sees a half-written file
      const tmp = `${path}.${process.pid}.${Date.now()}.tmp`
      await writeFile(tmp, await toBuffer(body))
      await rename(tmp, path)
    },
    async get(key) {
      const m = await meta(key)
      if (!m) return null
      const body = Readable.toWeb(createReadStream(pathOf(key))) as ReadableStream<Uint8Array>
      return { ...m, body }
    },
    async delete(key) {
      await rm(pathOf(key), { force: true })
    },
    head: meta,
    ...storageLinks(opts),
  }
}
