import { media, mediaChannels } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { Db } from "../../../platform"
import { MediaError } from "../types"

/** Row id of a library image a page may show: ready, public and in this channel. */
export async function publicImageId(db: Db, channelId: number, publicId: string): Promise<number> {
  const rows = await db
    .select({ id: media.id, bucket: media.bucket, mime: media.mime })
    .from(media)
    .innerJoin(
      mediaChannels,
      and(eq(mediaChannels.mediaId, media.id), eq(mediaChannels.channelId, channelId)),
    )
    .where(and(eq(media.publicId, publicId), eq(media.status, "ready")))
    .limit(1)
  const row = rows[0]
  if (!row) throw new MediaError("NOT_FOUND", "image not found in this channel")
  if (row.bucket !== "public" || !(row.mime ?? "").startsWith("image/")) {
    throw new MediaError("INVALID_INPUT", "the file must be a public image")
  }
  return row.id
}
