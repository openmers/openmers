import { createReadStream } from "node:fs"
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { Readable } from "node:stream"
import type { ReadableStream as NodeReadableStream } from "node:stream/web"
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

function toWritable(body: StorageBody) {
  if (body instanceof ReadableStream) return Readable.fromWeb(body as NodeReadableStream)
  return body instanceof ArrayBuffer ? new Uint8Array(body) : body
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
      const tmp = `${path}.${crypto.randomUUID()}.tmp`
      try {
        await writeFile(tmp, toWritable(body))
        await rename(tmp, path)
      } catch (error) {
        await rm(tmp, { force: true })
        throw error
      }
    },
    async get(key) {
      const m = await meta(key)
      if (!m) return null
      const body = Readable.toWeb(createReadStream(pathOf(key))) as ReadableStream<Uint8Array>
      return { ...m, body }
    },
    async getRange(key, start, end) {
      const file = createReadStream(pathOf(key), { start, end })
      return Readable.toWeb(file) as ReadableStream<Uint8Array>
    },
    async delete(key) {
      await rm(pathOf(key), { force: true })
    },
    head: meta,
    ...storageLinks(opts),
  }
}
