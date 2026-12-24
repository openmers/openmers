import { createHmac, timingSafeEqual } from "node:crypto"
import type { SignedUrlOptions, Storage } from "@openmers/core"

export const STORAGE_ROUTE = "/storage/"

/** A driver whose objects and signed links the API itself serves under `/storage/<key>`. */
export type ServedStorage = Storage & {
  /** Bytes `start..end` (both included): a browser asks for a video piece by piece. */
  getRange(key: string, start: number, end: number): Promise<ReadableStream<Uint8Array> | null>
  /** Signature check of a `/storage/<key>?expires=&sig=` request. */
  verify(
    method: string,
    key: string,
    expires: string | undefined,
    sig: string | undefined,
    now: number,
  ): boolean
}

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  webm: "video/webm",
  csv: "text/csv;charset=utf-8",
  pdf: "application/pdf",
  zip: "application/zip",
  epub: "application/epub+zip",
}

/**
 * Type by extension, never the uploader's claim: these objects share the API's origin, so an
 * uploaded page must not be served as HTML.
 */
export function typeOfKey(key: string): string | undefined {
  return TYPES[key.split(".").pop() ?? ""]
}

/** `public/...` or `private/...`, no `..`, no empty segment: keys can never leave the store. */
export function isSafeKey(key: string): boolean {
  return (
    /^(public|private)(\/[A-Za-z0-9_.-]+)+$/.test(key) &&
    !key.split("/").some((s) => s === "." || s === "..")
  )
}

/** Links to `<baseUrl>/storage/<key>`, HMAC-signed for uploads and private reads. */
export function storageLinks(opts: { baseUrl: string; secret: string }) {
  const base = opts.baseUrl.replace(/\/+$/, "")
  const sign = (method: string, key: string, expires: number) =>
    createHmac("sha256", opts.secret).update(`${method}\n${key}\n${expires}`).digest("hex")
  const verify: ServedStorage["verify"] = (method, key, expires, sig, now) => {
    const at = Number(expires)
    if (!isSafeKey(key) || !Number.isSafeInteger(at) || at < now || !sig) return false
    const want = Buffer.from(sign(method, key, at), "hex")
    const got = Buffer.from(sig, "hex")
    return got.length === want.length && timingSafeEqual(got, want)
  }
  return {
    url: (key: string) => `${base}${STORAGE_ROUTE}${key}`,
    signedUrl: async (key: string, o: SignedUrlOptions) => {
      if (!isSafeKey(key)) throw new Error(`invalid storage key: ${key}`)
      const expires = o.now + o.expiresIn * 1000
      return `${base}${STORAGE_ROUTE}${key}?expires=${expires}&sig=${sign(o.method, key, expires)}`
    },
    verify,
  }
}
