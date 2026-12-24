import { sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../../platform"
import { type AuditEntry, auditStatement } from "../../audit"
import { purgeContent } from "../../cache"
import { inChannel, notUsed, unlinkChannels } from "../delete/deleteMedia"
import { type MediaCtx, MediaError } from "../types"
import { reindexShowing } from "./changed"

/** Texts that hold a file's address: table, column. */
const TEXTS = [
  ["page_translations", "body_md"],
  ["post_translations", "body_md"],
  ["post_translations", "excerpt"],
  ["product_translations", "description"],
  ["collection_translations", "description"],
  ["notification_templates", "body"],
  ["store_app_records", "data"],
] as const

const kindOf = (mime: unknown) => String(mime).split("/")[0]

/**
 * Puts the freshly uploaded file `withId` in the place of `id`: everything that showed the old one shows
 * the new one, and the upload leaves the library as an item of its own. Name, text and folder stay.
 * The old object stays in storage, so mails already sent and pages open right now keep their picture.
 */
export async function replaceMedia(
  ctx: MediaCtx & { channel: { id: number } },
  input: { id: string; withId: string },
  audit: Pick<AuditEntry, "actor" | "requestId">,
): Promise<void> {
  const p = ctx.platform
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "id", "public_id", "bucket", "key", "mime", "bytes", "width", "height",
        "sizes" FROM "media"
      WHERE "public_id" IN (${input.id}, ${input.withId}) AND "status" = 'ready'
        AND "owner_kind" IS NULL AND ${inChannel(ctx.channel.id)}`),
  ])
  const old = rows.find((row) => row.public_id === input.id)
  const next = rows.find((row) => row.public_id === input.withId)
  if (!old || !next || old === next) throw new MediaError("NOT_FOUND", "media not found")
  if (old.bucket !== next.bucket || kindOf(old.mime) !== kindOf(next.mime)) {
    throw new MediaError("INVALID_INPUT", "the new file must be of the same kind")
  }
  const oldKey = String(old.key)
  const newKey = String(next.key)
  const id = Number(old.id)
  const fresh = sql`"id" = ${Number(next.id)} AND ${notUsed}`
  // Still conditional on the upload being unused: its row must be gone before its key can move.
  const moved = sql`NOT EXISTS (SELECT 1 FROM "media" n WHERE n."id" = ${Number(next.id)})`
  const result = await p.atomic([
    unlinkChannels(fresh),
    sqlStatement(sql`DELETE FROM "media" WHERE ${fresh}`),
    sqlStatement(sql`UPDATE "media" SET "key" = ${newKey}, "mime" = ${next.mime},
      "bytes" = ${next.bytes}, "width" = ${next.width}, "height" = ${next.height},
      "sizes" = ${next.sizes}, "updated_at" = ${ctx.now} WHERE "id" = ${id} AND ${moved}`),
    ...TEXTS.map(([table, column]) => {
      const text = sql.identifier(column)
      return sqlStatement(sql`UPDATE ${sql.identifier(table)}
        SET ${text} = replace(${text}, ${oldKey}, ${newKey})
        WHERE instr(${text}, ${oldKey}) > 0 AND ${moved}`)
    }),
    auditStatement(
      p.db,
      {
        ...audit,
        action: "media:write",
        entityType: "media",
        entityPublicId: input.id,
        channelId: ctx.channel.id,
        before: { key: oldKey },
        after: { key: newKey },
      },
      ctx.now,
      moved,
    ),
    ...(await reindexShowing(p, { id, key: oldKey }, ctx.now)),
  ])
  if (!affected(result, 2)) throw new MediaError("IN_USE", "the new file is already in use")
  // pages, posts, the logo and own fields may all show it
  await purgeContent(p.purge, [])
}
