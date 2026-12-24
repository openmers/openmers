import { media } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { sqlStatement } from "../../../platform"
import { type AuditEntry, auditStatement } from "../../audit"
import { BLOG, purgeContent } from "../../cache"
import { inChannel } from "../delete/deleteMedia"
import { type MediaCtx, MediaError } from "../types"
import { sanitizeFileName } from "../upload/fileName"
import { reindexShowing } from "./changed"

export type UpdateMediaInput = {
  id: string
  fileName?: string
  alt?: string | null
  folder?: string | null
}

/** Changes a library file's name, alternative text or folder; a new text reaches the products showing it. */
export async function updateMedia(
  ctx: MediaCtx & { channel: { id: number } },
  input: UpdateMediaInput,
  audit: Pick<AuditEntry, "actor" | "requestId">,
): Promise<void> {
  const p = ctx.platform
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "id", "file_name", "alt", "folder" FROM "media"
      WHERE "public_id" = ${input.id} AND "owner_kind" IS NULL AND ${inChannel(ctx.channel.id)}`),
  ])
  const row = rows[0]
  if (!row) throw new MediaError("NOT_FOUND", "media not found")
  const patch = {
    ...(input.fileName === undefined ? {} : { fileName: sanitizeFileName(input.fileName) }),
    ...(input.alt === undefined ? {} : { alt: input.alt?.trim() || null }),
    ...(input.folder === undefined ? {} : { folder: input.folder?.trim() || null }),
  }
  const newText = patch.alt !== undefined && patch.alt !== row.alt
  const id = Number(row.id)
  await p.atomic([
    p.db
      .update(media)
      .set({ ...patch, updatedAt: ctx.now })
      .where(eq(media.id, id))
      .toSQL(),
    auditStatement(
      p.db,
      {
        ...audit,
        action: "media:write",
        entityType: "media",
        entityPublicId: input.id,
        channelId: ctx.channel.id,
        before: { fileName: row.file_name, alt: row.alt, folder: row.folder },
        after: patch,
      },
      ctx.now,
    ),
    ...(newText ? await reindexShowing(p, { id }, ctx.now) : []),
  ])
  if (newText) await purgeContent(p.purge, [BLOG])
}
