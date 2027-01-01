import { mixedTarget } from "@openmers/contract/fieldKinds"
import { type SQL, sql } from "drizzle-orm"
import { parseJsonOr } from "../../../lib/json"
import { listFieldDefinitions } from "../../fieldDefinitions/queries"
import { referenceIds } from "../../fieldDefinitions/references"
import { type ShownField, shownFields } from "../../fieldDefinitions/shownFields"
import type { FieldEntity } from "../../fieldDefinitions/types"
import type { CatalogIndexCtx } from "./shared"

/** A record a custom field points at, ready to link to or to show in place. */
export type ShownReference =
  | { kind: "product" | "collection" | "page" | "post"; name: string; slug: string }
  | { kind: "variant"; name: string; slug: string; sku: string }
  | { kind: "file"; name: string; url: string; mime: string }
  | { kind: "entry"; name: string; fields: ShownField[] }

type Found = Map<string, ShownReference>

/** Name and slug in the page's language, else in the shop's main one; only what the channel shows. */
function linked(
  ctx: CatalogIndexCtx,
  now: number,
  kind: "collection" | "page" | "post",
  ids: SQL,
): SQL {
  const [table, title] = {
    collection: ["collection", "name"],
    page: ["page", "title"],
    post: ["post", "title"],
  }[kind] as [string, string]
  const t = (text: string) => sql.raw(text)
  return sql`SELECT r.public_id AS id, t.${t(title)} AS name, t.slug AS slug
    FROM ${t(`${table}s`)} r
    JOIN ${t(`${table}_channels`)} c ON c.${t(`${table}_id`)} = r.id AND c.channel_id = ${ctx.channel.id}
    JOIN ${t(`${table}_translations`)} t ON t.${t(`${table}_id`)} = r.id
      AND t.lang IN (${ctx.lang}, ${ctx.channel.defaultLang})
    WHERE r.deleted_at IS NULL AND r.public_id IN (${ids})
      ${kind === "collection" ? sql`` : sql`AND r.status = 'published' AND r.published_at <= ${now}`}
    ORDER BY CASE WHEN t.lang = ${ctx.lang} THEN 1 ELSE 0 END`
}

async function load(
  ctx: CatalogIndexCtx,
  now: number,
  depth: number,
  to: string,
  wanted: string[],
): Promise<Found> {
  const { db, storage } = ctx.platform
  const ids = sql`SELECT value FROM json_each(${JSON.stringify(wanted)})`
  if (to === "file") {
    const rows = await db.all<{ id: string; key: string; name: string | null; mime: string }>(
      sql`SELECT public_id AS id, key, file_name AS name, mime FROM media
        WHERE status = 'ready' AND bucket = 'public' AND public_id IN (${ids})`,
    )
    return new Map(
      rows.map(({ id, key, name, mime }) => [
        id,
        { kind: "file", name: name ?? id, url: storage.url(key), mime: mime ?? "" },
      ]),
    )
  }
  if (to === "product" || to === "collection" || to === "page" || to === "post") {
    const query =
      to === "product"
        ? sql`SELECT p.public_id AS id, json_extract(v.data, '$.name') AS name, v.slug AS slug
            FROM products p JOIN product_view v ON v.product_id = p.id
              AND v.channel_id = ${ctx.channel.id} AND v.lang = ${ctx.lang}
            WHERE p.public_id IN (${ids})`
        : linked(ctx, now, to, ids)
    const rows = await db.all<{ id: string; name: string; slug: string }>(query)
    // a later row is in the page's own language and wins
    return new Map(rows.map(({ id, name, slug }) => [id, { kind: to, name, slug }]))
  }
  if (to === "variant") {
    const rows = await db.all<{ id: string; name: string; slug: string; sku: string }>(
      sql`SELECT x.public_id AS id, x.sku AS sku, json_extract(v.data, '$.name') AS name, v.slug AS slug
        FROM product_variants x JOIN product_view v ON v.product_id = x.product_id
          AND v.channel_id = ${ctx.channel.id} AND v.lang = ${ctx.lang}
        WHERE x.deleted_at IS NULL AND x.public_id IN (${ids})`,
    )
    return new Map(rows.map(({ id, ...row }) => [id, { kind: "variant", ...row }]))
  }
  const [definitions, rows] = await Promise.all([
    // entries of any kind may come from a mixed field
    listFieldDefinitions(db, to === "entry" ? undefined : [to as FieldEntity]),
    db.all<{ id: string; type: string; name: string; fields: string | null }>(
      sql`SELECT e.public_id AS id, t.public_id AS type, e.name AS name, e.custom_fields AS fields
        FROM content_entries e JOIN content_types t ON t.id = e.type_id
        WHERE e.status = 'active' AND e.public_id IN (${ids})`,
    ),
  ])
  const lists = rows.map(({ type, fields }) =>
    shownFields(
      definitions.filter(({ entity }) => entity === type),
      parseJsonOr(fields ?? "{}", {}),
      ctx.lang,
      ctx.channel.defaultLang,
    ),
  )
  const resolved = await resolveReferences(ctx, lists, now, depth + 1)
  return new Map(
    rows.map(({ id, name }, i) => [id, { kind: "entry", name, fields: resolved[i] ?? [] }]),
  )
}

const kindOf = (to: string | undefined, id: string) => (to === "mixed" ? mixedTarget(id) : to)

/** Entries inside entries are followed this far, so two that point at each other end. */
const MAX_DEPTH = 2

/**
 * Replaces the ids of reference fields with the records they name; one that is gone, hidden or a draft
 * is left out. The lists are answered in the order given, with one read per kind of record.
 */
export async function resolveReferences(
  ctx: CatalogIndexCtx,
  lists: readonly ShownField[][],
  now = Date.now(),
  depth = 0,
): Promise<ShownField[][]> {
  const wanted = new Map<string, Set<string>>()
  for (const { type, to, value } of lists.flat()) {
    if (type !== "reference" || !to || depth > MAX_DEPTH) continue
    for (const id of referenceIds(value)) {
      const kind = kindOf(to, id)
      if (kind) wanted.set(kind, (wanted.get(kind) ?? new Set()).add(id))
    }
  }
  const found = new Map(
    await Promise.all(
      [...wanted].map(
        async ([to, ids]) => [to, await load(ctx, now, depth, to, [...ids])] as const,
      ),
    ),
  )
  return lists.map((fields) =>
    fields.flatMap(({ to, ...field }) => {
      if (field.type !== "reference") return [field]
      const records = referenceIds(field.value).flatMap(
        (id) => found.get(kindOf(to, id) ?? "")?.get(id) ?? [],
      )
      return records.length > 0 ? [{ ...field, value: records }] : []
    }),
  )
}

/** The product page's own fields and those of its variants, with their references resolved. */
export async function withReferences(
  ctx: CatalogIndexCtx,
  product: Record<string, unknown>,
  now?: number,
): Promise<Record<string, unknown>> {
  const variants = (product.variants ?? []) as { fields?: ShownField[] }[]
  const lists = [product.fields as ShownField[] | undefined, ...variants.map((v) => v.fields)]
  if (!lists.some((fields) => fields?.some((field) => field.type === "reference"))) return product
  const [own, ...rest] = await resolveReferences(
    ctx,
    lists.map((fields) => fields ?? []),
    now,
  )
  return { ...product, fields: own, variants: variants.map((v, i) => ({ ...v, fields: rest[i] })) }
}
