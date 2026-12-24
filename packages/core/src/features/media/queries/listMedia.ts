import { sql } from "drizzle-orm"
import { escapeLike } from "../../../lib/like"
import { type Platform, sqlStatement } from "../../../platform"
import { inChannel } from "../delete/deleteMedia"
import { type ImageView, imageView } from "../links/mediaUrl"

export type MediaListItem = {
  id: string
  bucket: "public" | "private"
  mime: string | null
  bytes: number | null
  /** Sanitized upload basename; null for files uploaded before the column existed. */
  fileName: string | null
  alt: string | null
  folder: string | null
  /** Address of a public video. */
  videoUrl: string | null
  /** Public pictures only; private files are reached through a signed link. */
  image: ImageView | null
  createdAt: number
}

export const MEDIA_PAGE_MAX = 100

const isVideo = (mime: unknown) => String(mime).startsWith("video/")

function parseSizes(value: string): number[] {
  try {
    const parsed = JSON.parse(value) as unknown
    return Array.isArray(parsed) ? (parsed as number[]) : []
  } catch {
    return []
  }
}

/**
 * Admin library: ready items of the caller's channel not owned by a cart/order, newest first,
 * keyset on the id.
 * shortcut: no index on `(owner_kind, id)`; the PK walk filters the rows, add one if libraries grow.
 */
export async function listMedia(
  ctx: { platform: Pick<Platform, "batch" | "storage">; channel: { id: number } },
  input: { cursor?: number; limit?: number; mime?: string; q?: string; folder?: string },
): Promise<{ items: MediaListItem[]; nextCursor: number | null }> {
  const limit = Math.min(Math.max(1, input.limit ?? 50), MEDIA_PAGE_MAX)
  const after = input.cursor === undefined ? sql`` : sql`AND "id" < ${input.cursor}`
  // A trailing "/" means a type prefix ("image/"); "other" is neither image, video nor PDF; else an exact type.
  const mime = input.mime
  const byMime = !mime
    ? sql``
    : mime === "other"
      ? sql`AND coalesce("mime", '') NOT LIKE 'image/%'
        AND coalesce("mime", '') NOT LIKE 'video/%' AND coalesce("mime", '') <> 'application/pdf'`
      : mime.endsWith("/")
        ? sql`AND substr("mime", 1, ${mime.length}) = ${mime}`
        : sql`AND "mime" = ${mime}`
  const like = `%${escapeLike(input.q?.trim() ?? "")}%`
  const byText = input.q?.trim()
    ? sql`AND ("file_name" LIKE ${like} ESCAPE '\\' OR "alt" LIKE ${like} ESCAPE '\\')`
    : sql``
  const byFolder = input.folder ? sql`AND "folder" = ${input.folder}` : sql``
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "id", "public_id", "bucket", "key", "file_name", "alt", "folder", "mime", "bytes", "width",
        "height", "sizes", "created_at" FROM "media"
      WHERE "status" = 'ready' AND "owner_kind" IS NULL AND ${inChannel(ctx.channel.id)} ${after} ${byMime}
        ${byText} ${byFolder}
      ORDER BY "id" DESC LIMIT ${limit + 1}`),
  ])
  const page = rows.slice(0, limit)
  const num = (v: unknown) => (v === null ? null : Number(v))
  const items = page.map((r) => ({
    id: String(r.public_id),
    bucket: r.bucket as MediaListItem["bucket"],
    mime: r.mime === null ? null : String(r.mime),
    bytes: num(r.bytes),
    fileName: r.file_name === null ? null : String(r.file_name),
    alt: r.alt === null ? null : String(r.alt),
    folder: r.folder === null ? null : String(r.folder),
    videoUrl:
      r.bucket === "public" && isVideo(r.mime) ? ctx.platform.storage.url(String(r.key)) : null,
    image:
      r.bucket === "public" && !isVideo(r.mime)
        ? imageView(ctx.platform.storage, {
            key: String(r.key),
            width: num(r.width),
            height: num(r.height),
            sizes: typeof r.sizes === "string" ? parseSizes(r.sizes) : [],
          })
        : null,
    createdAt: Number(r.created_at),
  }))
  const last = page.at(-1)
  return { items, nextCursor: rows.length > limit && last ? Number(last.id) : null }
}

/** The folder names in use in the channel, in order. */
export async function mediaFolders(ctx: {
  platform: Pick<Platform, "batch">
  channel: { id: number }
}): Promise<string[]> {
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT DISTINCT "folder" FROM "media"
      WHERE "folder" IS NOT NULL AND "status" = 'ready' AND "owner_kind" IS NULL
        AND ${inChannel(ctx.channel.id)} ORDER BY "folder" LIMIT 200`),
  ])
  return rows.map((row) => String(row.folder))
}
