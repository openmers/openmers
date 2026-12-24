import { DomainError, registerDomainStatus } from "../../errors"
import type { Platform } from "../../platform"
import type { FileMime, SniffedMime, VideoMime } from "./upload/sniffMagic"

/** `channel`: the caller's channel; library rows are visible only in channels they are attached to. */
export type MediaCtx = { platform: Platform; now: number; channel?: { id: number } }

export type MediaErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  /** The client has not uploaded the object yet; confirm may be retried. */
  | "NOT_UPLOADED"
  /** Referenced by a product, digital asset, fulfillment, poster or store logo. */
  | "IN_USE"

const MEDIA_STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  NOT_UPLOADED: 409,
  IN_USE: 409,
} as const satisfies Record<MediaErrorCode, number>
registerDomainStatus(MEDIA_STATUS)

export class MediaError extends DomainError<MediaErrorCode> {
  constructor(
    readonly code: MediaErrorCode,
    message: string,
  ) {
    super(message, MEDIA_STATUS[code])
  }
}

/** Server-side limits; the client-declared type and size are checked again on confirm. */
export type UploadPolicy = {
  mimes: readonly (SniffedMime | FileMime | VideoMime)[]
  maxBytes: number
  /** Limit for videos; `maxBytes` when missing. */
  maxVideoBytes?: number
  maxPixels: number
}

/** Customer personalization images: PNG/JPEG/WebP, 10 MB, 8000 px (12-medya). */
export const CUSTOMER_UPLOADS: UploadPolicy = {
  mimes: ["image/png", "image/jpeg", "image/webp"],
  maxBytes: 10 * 1024 * 1024,
  maxPixels: 8000,
}

const ADMIN_IMAGES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const

/** Admin media: raster images including GIF, and videos the browser plays as they are. */
export const ADMIN_UPLOADS: UploadPolicy = {
  mimes: [...ADMIN_IMAGES, "video/mp4", "video/webm"],
  maxBytes: 20 * 1024 * 1024,
  maxVideoBytes: 100 * 1024 * 1024,
  maxPixels: 8000,
}

/**
 * Admin private files (digital product downloads): images plus PDF/ZIP/EPUB. Never served by the
 * public URL; read only through a signed link.
 * shortcut: the local disk driver buffers a `PUT` in memory, so the cap stays at 100 MB; raise it
 * once that route streams to disk.
 */
export const PRIVATE_ADMIN_UPLOADS: UploadPolicy = {
  mimes: [...ADMIN_IMAGES, "application/pdf", "application/zip", "application/epub+zip"],
  maxBytes: 100 * 1024 * 1024,
  maxPixels: ADMIN_UPLOADS.maxPixels,
}

/** Largest file of this type the policy takes. */
export const maxBytesOf = (policy: UploadPolicy, mime: string | null) =>
  mime?.startsWith("video/") ? (policy.maxVideoBytes ?? policy.maxBytes) : policy.maxBytes

export const EXTENSIONS: Record<SniffedMime | FileMime | VideoMime, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "application/pdf": "pdf",
  "application/zip": "zip",
  "application/epub+zip": "epub",
}

/** Signed upload and private read links live 15 minutes (12-medya). */
export const LINK_TTL_SECONDS = 900

/** Unconfirmed uploads are swept after one hour. */
export const PENDING_TTL_MS = 3_600_000
