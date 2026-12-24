import { type SQL, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { inChannel } from "../delete/deleteMedia"
import { MediaError } from "../types"

export type MediaUsageKind =
  | "product"
  | "variant"
  | "collection"
  | "page"
  | "post"
  | "entry"
  | "digital"
  | "logo"
  | "email"
  | "app"

/** `id` opens the record; for `variant` and `digital` it is the product's, for `email` the mail type. */
export type MediaUsage = { kind: MediaUsageKind; id: string; label: string }

const LIMIT = 50

const productName = (id: SQL) => sql`(SELECT t."name" FROM "product_translations" t
  WHERE t."product_id" = ${id} ORDER BY t."channel_id" IS NOT NULL, t."id" LIMIT 1)`

/** Where a library file is shown: products, texts, fields, the logo, mails and the shop's own apps. */
export async function mediaUsage(
  ctx: { platform: Pick<Platform, "batch">; channel: { id: number } },
  input: { id: string },
): Promise<MediaUsage[]> {
  const p = ctx.platform
  const [found = []] = await p.batch([
    sqlStatement(sql`SELECT "id", "key" FROM "media"
      WHERE "public_id" = ${input.id} AND "owner_kind" IS NULL AND ${inChannel(ctx.channel.id)}`),
  ])
  const row = found[0]
  if (!row) throw new MediaError("NOT_FOUND", "media not found")
  const id = Number(row.id)
  const stem = String(row.key).replace(/\.[^.]*$/, "")
  const shows = (column: SQL) => sql`instr(${column}, ${stem}) > 0`
  const field = (alias: string) =>
    sql`instr(${sql.identifier(alias)}."custom_fields", ${input.id}) > 0`
  const text = (kind: string, name: string, columns: string[], extra = sql`0`) => {
    const owner = sql.identifier(`${kind}_id`)
    const inText = sql.join(
      columns.map((column) => shows(sql`t.${sql.identifier(column)}`)),
      sql` OR `,
    )
    return sqlStatement(sql`SELECT ${kind} AS kind, o."public_id" AS id,
        min(t.${sql.identifier(name)}) AS label
      FROM ${sql.identifier(`${kind}s`)} o
      JOIN ${sql.identifier(`${kind}_translations`)} t ON t.${owner} = o."id"
      WHERE o."deleted_at" IS NULL AND (${inText} OR ${field("o")} OR ${extra})
      GROUP BY o."id" LIMIT ${LIMIT}`)
  }
  const results = await p.batch([
    text(
      "product",
      "name",
      ["description"],
      sql`o."id" IN (SELECT "product_id" FROM "product_assets" WHERE "asset_id" = ${id})`,
    ),
    sqlStatement(sql`SELECT 'variant' AS kind, p."public_id" AS id, v."sku" AS label
      FROM "product_variants" v JOIN "products" p ON p."id" = v."product_id"
      WHERE v."deleted_at" IS NULL AND ${field("v")} LIMIT ${LIMIT}`),
    text("collection", "name", ["description"], sql`o."image_media_id" = ${id}`),
    text("page", "title", ["body_md"]),
    text("post", "title", ["body_md", "excerpt"], sql`o."cover_media_id" = ${id}`),
    sqlStatement(sql`SELECT 'entry' AS kind, e."public_id" AS id, e."name" AS label
      FROM "content_entries" e WHERE ${field("e")} LIMIT ${LIMIT}`),
    sqlStatement(sql`SELECT DISTINCT 'digital' AS kind, p."public_id" AS id,
        ${productName(sql`p."id"`)} AS label
      FROM "digital_assets" d JOIN "product_variants" v ON v."id" = d."variant_id"
      JOIN "products" p ON p."id" = v."product_id" WHERE d."media_id" = ${id} LIMIT ${LIMIT}`),
    sqlStatement(sql`SELECT 'logo' AS kind, '' AS id, 'Store logo' AS label FROM "settings"
      WHERE "key" = 'store.logo_media_id' AND json_extract("value", '$') = ${input.id} LIMIT 1`),
    sqlStatement(sql`SELECT DISTINCT 'email' AS kind, "type" AS id, "type" AS label
      FROM "notification_templates" WHERE ${shows(sql`"body"`)} LIMIT ${LIMIT}`),
    sqlStatement(sql`SELECT DISTINCT 'app' AS kind, a."key" AS id, a."key" AS label
      FROM "store_app_records" r JOIN "store_apps" a ON a."id" = r."app_id"
      WHERE ${shows(sql`r."data"`)} LIMIT ${LIMIT}`),
  ])
  return results.flat().map((item) => ({
    kind: item.kind as MediaUsageKind,
    id: String(item.id),
    label: String(item.label ?? item.id),
  }))
}
