import { PUBLIC_CACHE_CONTROL, type S3StorageOptions, s3Storage } from "@openmers/core"
import { type ServedStorage, storageLinks, typeOfKey } from "../storageLinks"
import type { R2Bucket } from "./bindings"

export type R2StorageOptions = {
  /** Public origin serving `public/` keys (`OPENMERS_MEDIA_URL`). */
  publicBaseUrl?: string
  /**
   * S3 API access to the same bucket. The R2 binding cannot presign, so `signedUrl` needs it;
   * only the presigner is used (the public base URL is not part of the signature).
   */
  s3?: Omit<S3StorageOptions, "publicBaseUrl"> & { publicBaseUrl?: string }
  /** The API's own origin and HMAC key: `/storage/<key>` serves what the two above do not cover. */
  links?: { baseUrl: string; secret: string }
}

const MISSING_PUBLIC_URL =
  "R2 public URLs need OPENMERS_MEDIA_URL (the bucket's public origin or CDN domain) or OPENMERS_PUBLIC_URL"

const MISSING_SIGNED_URL =
  "the R2 binding cannot presign URLs: set OPENMERS_PUBLIC_URL, or OPENMERS_S3_ENDPOINT, OPENMERS_S3_BUCKET, " +
  "OPENMERS_S3_ACCESS_KEY_ID and OPENMERS_S3_SECRET_ACCESS_KEY (R2 S3 API), to enable signed links"

/**
 * `Storage` over an R2 binding (`01-platform-arayuzu` §10, `12-medya`). Object operations stay on
 * the binding (no credentials in the Worker); `signedUrl` reuses the S3-compatible presigner because
 * presigning needs the secret key. Without a media domain or S3 keys the API serves the objects
 * itself (`links`), so a bucket binding alone is enough; private keys always need a signed link.
 * shortcut: such reads pass through the Worker; set OPENMERS_MEDIA_URL when image traffic grows.
 */
export function r2Storage(bucket: R2Bucket, opts: R2StorageOptions = {}): ServedStorage {
  const base = opts.publicBaseUrl?.replace(/\/+$/, "")
  const links = opts.links && storageLinks(opts.links)
  const presigner = opts.s3
    ? s3Storage({ ...opts.s3, publicBaseUrl: opts.s3.publicBaseUrl ?? base ?? "" })
    : undefined

  return {
    async put(key, body, o) {
      const httpMetadata: { contentType?: string; cacheControl?: string } = {}
      if (o?.contentType) httpMetadata.contentType = o.contentType
      // Keys are immutable (random or content digest), so a year of caching is safe.
      if (key.startsWith("public/")) httpMetadata.cacheControl = PUBLIC_CACHE_CONTROL
      await bucket.put(
        key,
        body as ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string,
        Object.keys(httpMetadata).length > 0 ? { httpMetadata } : undefined,
      )
    },
    async get(key) {
      const object = await bucket.get(key)
      if (!object) return null
      return {
        size: object.size,
        contentType: object.httpMetadata?.contentType ?? typeOfKey(key),
        etag: object.httpEtag ?? object.etag,
        body: object.body,
      }
    },
    async getRange(key, start, end) {
      const object = await bucket.get(key, { range: { offset: start, length: end - start + 1 } })
      return object?.body ?? null
    },
    async delete(key) {
      await bucket.delete(key)
    },
    async head(key) {
      const object = await bucket.head(key)
      if (!object) return null
      return {
        size: object.size,
        contentType: object.httpMetadata?.contentType ?? typeOfKey(key),
        etag: object.httpEtag ?? object.etag,
      }
    },
    url(key) {
      if (base) return `${base}/${key}`
      if (links) return links.url(key)
      throw new Error(MISSING_PUBLIC_URL)
    },
    async signedUrl(key, o) {
      const signer = presigner ?? links
      if (!signer) throw new Error(MISSING_SIGNED_URL)
      return signer.signedUrl(key, o)
    },
    verify: links?.verify ?? (() => false),
  }
}
