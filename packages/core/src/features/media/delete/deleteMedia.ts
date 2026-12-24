import { type SQL, sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../../platform"
import { type AuditEntry, auditStatement } from "../../audit"
import { sizedKey } from "../images/sizeLadder"
import { type MediaCtx, MediaError } from "../types"

/**
 * No usage row points at `media` (alias of the outer row), including a channel/global store logo.
 * Every usage column is listed here;
 * a new usage table must be added or deletes would orphan it (the FK would then refuse instead).
 */
export const notUsed: SQL = sql`NOT EXISTS (SELECT 1 FROM "product_assets" WHERE "asset_id" = "media"."id")
  AND NOT EXISTS (SELECT 1 FROM "digital_assets" WHERE "media_id" = "media"."id")
  AND NOT EXISTS (SELECT 1 FROM "digital_entitlements" WHERE "media_id" = "media"."id")
  AND NOT EXISTS (SELECT 1 FROM "fulfillments" WHERE "label_media_id" = "media"."id")
  AND NOT EXISTS (SELECT 1 FROM "media" m2 WHERE m2."poster_media_id" = "media"."id")
  AND NOT EXISTS (SELECT 1 FROM "posts" WHERE "cover_media_id" = "media"."id")
  AND NOT EXISTS (SELECT 1 FROM "collections" WHERE "image_media_id" = "media"."id")
  AND NOT EXISTS (SELECT 1 FROM "settings" s
    WHERE s."key" = 'store.logo_media_id'
      AND s."scope" IN ('global', 'channel')
      AND json_extract(s."value", '$') = "media"."public_id")`

/** Path of the file without its ending, so an address of a smaller size is found too. */
const stem = sql`substr("media"."key", 1, instr("media"."key" || '.', '.') - 1)`

/** Records whose own fields can point at a library file. */
export const FIELD_TABLES = [
  "products",
  "product_variants",
  "collections",
  "pages",
  "posts",
  "content_entries",
]

/**
 * No live text, e-mail template or record of a shop's own app shows the file; its address stands inside
 * the text there. Only for library items: customer uploads never appear in such texts.
 */
const notInTexts: SQL = sql.join(
  [
    ...[
      ["page", "body_md"],
      ["post", "body_md"],
      ["post", "excerpt"],
      ["product", "description"],
      ["collection", "description"],
    ].map(([kind, column]) => {
      const owner = sql.identifier(`${kind}_id`)
      return sql`NOT EXISTS (SELECT 1 FROM ${sql.identifier(`${kind}_translations`)} t
        JOIN ${sql.identifier(`${kind}s`)} o ON o."id" = t.${owner} AND o."deleted_at" IS NULL
        WHERE instr(t.${sql.identifier(String(column))}, ${stem}) > 0)`
    }),
    ...FIELD_TABLES.map(
      (table) => sql`NOT EXISTS (SELECT 1 FROM ${sql.identifier(table)} t
        WHERE instr(t."custom_fields", "media"."public_id") > 0)`,
    ),
    sql`NOT EXISTS (SELECT 1 FROM "notification_templates" t WHERE instr(t."body", ${stem}) > 0)`,
    sql`NOT EXISTS (SELECT 1 FROM "store_app_records" t WHERE instr(t."data", ${stem}) > 0)`,
  ],
  sql` AND `,
)

/** Channel links of the media rows matching `where`; runs right before the matching row delete. */
export function unlinkChannels(where: SQL) {
  return sqlStatement(sql`DELETE FROM "media_channels"
    WHERE "media_id" IN (SELECT "id" FROM "media" WHERE ${where})`)
}

/** The outer `media` row is attached to `channelId`. */
export function inChannel(channelId: number): SQL {
  return sql`EXISTS (SELECT 1 FROM "media_channels" mc
    WHERE mc."media_id" = "media"."id" AND mc."channel_id" = ${channelId})`
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return []
  }
}

/** Object keys of a row: the original plus its generated sizes. */
export function objectKeys(key: string, sizes: unknown): string[] {
  const list = typeof sizes === "string" ? parseJson(sizes) : sizes
  const widths = Array.isArray(list) ? list.filter((w): w is number => typeof w === "number") : []
  return [key, ...widths.map((w) => sizedKey(key, w))]
}

/**
 * Deletes a library media item (12-medya): one conditional statement `DELETE … WHERE NOT EXISTS
 * (usages)`, so a concurrent "attach" either lands first (delete refused) or hits the FK. Customer
 * uploads (owned by a cart/order) are not library items. Objects are removed after the row.
 * With `audit`, a `media:delete` row is written in the same transaction, only if the row is deleted.
 */
export async function deleteMedia(
  ctx: MediaCtx & { channel: { id: number } },
  input: { id: string },
  audit?: Pick<AuditEntry, "actor" | "requestId">,
): Promise<void> {
  const p = ctx.platform
  const [rows = [], links = []] = await p.batch([
    sqlStatement(sql`SELECT "key", "sizes" FROM "media"
      WHERE "public_id" = ${input.id} AND "owner_kind" IS NULL AND ${inChannel(ctx.channel.id)}`),
    sqlStatement(sql`SELECT "channel_id" FROM "media_channels"
      WHERE "media_id" IN (SELECT "id" FROM "media" WHERE "public_id" = ${input.id})
      ORDER BY "channel_id"`),
  ])
  const row = rows[0]
  if (!row) throw new MediaError("NOT_FOUND", "media not found")
  // the item leaves the library entirely (every channel), like a product delete
  const where = sql`"public_id" = ${input.id} AND "owner_kind" IS NULL AND ${notUsed}
    AND ${notInTexts}`
  // The audit row runs first, under the delete's own condition, so it exists only if the delete does.
  const auditRows = audit
    ? [
        auditStatement(
          p.db,
          {
            ...audit,
            action: "media:delete",
            entityType: "media",
            entityPublicId: input.id,
            channelId: ctx.channel.id,
            before: { id: input.id, key: row.key, channelIds: links.map((l) => l.channel_id) },
          },
          ctx.now,
          sql`EXISTS (SELECT 1 FROM "media" WHERE ${where})`,
        ),
      ]
    : []
  const result = await p.atomic([
    ...auditRows,
    unlinkChannels(where),
    sqlStatement(sql`DELETE FROM "media" WHERE ${where}`),
  ])
  if (!affected(result, auditRows.length + 1)) throw new MediaError("IN_USE", "media is in use")
  await Promise.allSettled(objectKeys(String(row.key), row.sizes).map((k) => p.storage.delete(k)))
}
