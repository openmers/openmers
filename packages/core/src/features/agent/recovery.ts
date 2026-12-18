import { type SQL, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"

/** How long an undone agent-created draft stays recoverable. */
export const DRAFT_RECOVERY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

/** Creation kinds that have a soft-delete column and can therefore be recovered. */
export type RecoverableDraftKind = "product" | "page" | "post" | "collection" | "variant"

/** Creation kinds without a soft-delete column (hard-deleted, nothing left to clear). */
export const UNRECOVERABLE_DRAFT_KINDS = ["promotion", "paymentMethod"] as const

export type RecoverableDraft = {
  kind: RecoverableDraftKind
  publicId: string
  name: string
  sessionId: string
  createdAt: number
  undoneAt: number
  productPublicId?: string
}

type Candidate = {
  kind: RecoverableDraftKind
  publicId: string
  sessionId: string
  createdAt: number
  undoneAt: number
  productPublicId?: string
}

/** Maps a stored undo record of a creation call to its recoverable draft kind, if any. */
function recoverableOf(undo: unknown): {
  kind: RecoverableDraftKind
  publicId: string
  productPublicId?: string
} | null {
  if (!undo || typeof undo !== "object") return null
  const record = undo as { kind?: unknown; publicId?: unknown; productPublicId?: unknown }
  if (typeof record.publicId !== "string") return null
  if (record.kind === "product.create") return { kind: "product", publicId: record.publicId }
  if (record.kind === "page.create") return { kind: "page", publicId: record.publicId }
  if (record.kind === "post.create") return { kind: "post", publicId: record.publicId }
  if (record.kind === "collection.create") return { kind: "collection", publicId: record.publicId }
  if (record.kind === "variant.create") {
    return {
      kind: "variant",
      publicId: record.publicId,
      ...(typeof record.productPublicId === "string"
        ? { productPublicId: record.productPublicId }
        : {}),
    }
  }
  return null
}

function idsOf(candidates: Candidate[], kind: RecoverableDraftKind): string[] {
  return [...new Set(candidates.filter((c) => c.kind === kind).map((c) => c.publicId))]
}

async function loadNames(
  platform: Pick<Platform, "batch">,
  kind: RecoverableDraftKind,
  ids: string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const list = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )
  let query: SQL
  if (kind === "product") {
    query = sql`SELECT p."public_id" AS "publicId",
        COALESCE((SELECT t."name" FROM "product_translations" t
          WHERE t."product_id" = p."id" ORDER BY t."id" ASC LIMIT 1), p."public_id") AS "name"
      FROM "products" p WHERE p."public_id" IN (${list}) AND p."deleted_at" IS NOT NULL`
  } else if (kind === "page") {
    query = sql`SELECT p."public_id" AS "publicId",
        COALESCE((SELECT t."title" FROM "page_translations" t
          WHERE t."page_id" = p."id" ORDER BY t."id" ASC LIMIT 1), p."public_id") AS "name"
      FROM "pages" p WHERE p."public_id" IN (${list}) AND p."deleted_at" IS NOT NULL`
  } else if (kind === "post") {
    query = sql`SELECT p."public_id" AS "publicId",
        COALESCE((SELECT t."title" FROM "post_translations" t
          WHERE t."post_id" = p."id" ORDER BY t."id" ASC LIMIT 1), p."public_id") AS "name"
      FROM "posts" p WHERE p."public_id" IN (${list}) AND p."deleted_at" IS NOT NULL`
  } else if (kind === "collection") {
    query = sql`SELECT c."public_id" AS "publicId",
        COALESCE((SELECT t."name" FROM "collection_translations" t
          WHERE t."collection_id" = c."id" ORDER BY t."id" ASC LIMIT 1), c."public_id") AS "name"
      FROM "collections" c WHERE c."public_id" IN (${list}) AND c."deleted_at" IS NOT NULL`
  } else {
    query = sql`SELECT v."public_id" AS "publicId", v."sku" AS "name"
      FROM "product_variants" v WHERE v."public_id" IN (${list}) AND v."deleted_at" IS NOT NULL`
  }
  const [rows = []] = await platform.batch([sqlStatement(query)])
  return new Map(
    (rows as unknown as { publicId: unknown; name: unknown }[]).map((row) => [
      String(row.publicId),
      String(row.name),
    ]),
  )
}

async function loadVariantParents(
  platform: Pick<Platform, "batch">,
  ids: string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const list = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT v."public_id" AS "publicId", p."public_id" AS "productPublicId"
      FROM "product_variants" v JOIN "products" p ON p."id" = v."product_id"
      WHERE v."public_id" IN (${list}) AND v."deleted_at" IS NOT NULL`),
  ])
  return new Map(
    (rows as unknown as { publicId: unknown; productPublicId: unknown }[]).map((row) => [
      String(row.publicId),
      String(row.productPublicId),
    ]),
  )
}

/**
 * Undone agent creations from the last 7 days whose record still exists soft-deleted. Kinds without a
 * soft-delete column (promotion, paymentMethod) are never listed because the record is gone.
 */
export async function listRecoverableAgentDrafts(
  platform: Pick<Platform, "batch">,
  channelId: number,
  now: number,
  adminId?: number,
): Promise<RecoverableDraft[]> {
  const cutoff = now - DRAFT_RECOVERY_WINDOW_MS
  const adminFilter = adminId === undefined ? sql`` : sql` AND s."admin_user_id" = ${adminId}`
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT tc."undo" AS "undo", tc."created_at" AS "createdAt",
        tc."undone_at" AS "undoneAt", s."public_id" AS "sessionId"
      FROM "agent_tool_calls" tc
      JOIN "agent_sessions" s ON s."id" = tc."session_id"
      WHERE s."channel_id" = ${channelId}
        AND tc."status" = 'done'
        AND tc."undone_at" IS NOT NULL
        AND tc."undone_at" >= ${cutoff}
        AND tc."undo" IS NOT NULL${adminFilter}
      ORDER BY tc."undone_at" DESC, tc."id" DESC`),
  ])

  const candidates: Candidate[] = []
  const seen = new Set<string>()
  for (const row of rows as unknown as Record<string, unknown>[]) {
    let undo: unknown = row.undo
    if (typeof undo === "string") {
      try {
        undo = JSON.parse(undo) as unknown
      } catch {
        continue
      }
    }
    const draft = recoverableOf(undo)
    if (!draft) continue
    const key = `${draft.kind}:${draft.publicId}`
    if (seen.has(key)) continue
    seen.add(key)
    candidates.push({
      ...draft,
      sessionId: String(row.sessionId),
      createdAt: Number(row.createdAt),
      undoneAt: Number(row.undoneAt),
    })
  }
  if (candidates.length === 0) return []

  const kinds: RecoverableDraftKind[] = ["product", "page", "post", "collection", "variant"]
  const names = new Map<RecoverableDraftKind, Map<string, string>>()
  for (const kind of kinds) {
    names.set(kind, await loadNames(platform, kind, idsOf(candidates, kind)))
  }
  const variantParentIds = await loadVariantParents(
    platform,
    candidates
      .filter((candidate) => candidate.kind === "variant")
      .map((candidate) => candidate.publicId),
  )
  const out: RecoverableDraft[] = []
  for (const candidate of candidates) {
    const name = names.get(candidate.kind)?.get(candidate.publicId)
    if (name === undefined) continue
    const productPublicId =
      candidate.kind === "variant"
        ? (candidate.productPublicId ?? variantParentIds.get(candidate.publicId))
        : undefined
    out.push({ ...candidate, name, ...(productPublicId ? { productPublicId } : {}) })
  }
  return out
}
