import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"

export type AgentDraftKind = "product" | "promotion" | "paymentMethod"

export type AgentDraft = {
  kind: AgentDraftKind
  publicId: string
  name: string
  sessionId: string
  createdAt: number
}

const MAX_DRAFTS = 100

type Candidate = {
  kind: AgentDraftKind
  publicId: string
  sessionId: string
  createdAt: number
}

/** Maps a stored undo record of a creation call to the draft kind it may have left behind. */
function draftOf(undo: unknown): { kind: AgentDraftKind; publicId: string } | null {
  if (!undo || typeof undo !== "object") return null
  const record = undo as { kind?: unknown; publicId?: unknown; code?: unknown }
  const publicId =
    typeof record.publicId === "string"
      ? record.publicId
      : typeof record.code === "string"
        ? record.code
        : null
  if (!publicId) return null
  if (record.kind === "product.create") return { kind: "product", publicId }
  if (record.kind === "promotion.create") return { kind: "promotion", publicId }
  if (
    record.kind === "paymentMethod.create" ||
    record.kind === "payment_method.create" ||
    record.kind === "payment_methods.create"
  ) {
    return { kind: "paymentMethod", publicId }
  }
  return null
}

type ProductRow = { publicId: string; status: string; deletedAt: number | null; name: string }
type PromoRow = { publicId: string; enabled: number | boolean; name: string }
type MethodRow = { publicId: string; enabled: number | boolean; name: string }

async function loadProducts(
  platform: Pick<Platform, "batch">,
  channelId: number,
  ids: string[],
): Promise<Map<string, ProductRow>> {
  if (ids.length === 0) return new Map()
  const list = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT p."public_id" AS "publicId", p."status" AS "status",
        p."deleted_at" AS "deletedAt",
        COALESCE((SELECT t."name" FROM "product_translations" t
          WHERE t."product_id" = p."id"
          ORDER BY CASE WHEN t."channel_id" = ${channelId} THEN 0
            WHEN t."channel_id" IS NULL THEN 1 ELSE 2 END, t."id" ASC LIMIT 1),
          p."public_id") AS "name"
      FROM "products" p WHERE p."public_id" IN (${list})`),
  ])
  return new Map(
    (rows as unknown as Record<string, unknown>[]).map((row) => [
      String(row.publicId),
      {
        publicId: String(row.publicId),
        status: String(row.status),
        deletedAt:
          row.deletedAt === null || row.deletedAt === undefined ? null : Number(row.deletedAt),
        name: String(row.name),
      },
    ]),
  )
}

async function loadPromotions(
  platform: Pick<Platform, "batch">,
  ids: string[],
): Promise<Map<string, PromoRow>> {
  if (ids.length === 0) return new Map()
  const list = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT "public_id" AS "publicId", "enabled" AS "enabled", "name" AS "name"
      FROM "promotions" WHERE "public_id" IN (${list})`),
  ])
  return new Map(
    (rows as unknown as PromoRow[]).map((row) => [
      String(row.publicId),
      { publicId: String(row.publicId), enabled: row.enabled, name: String(row.name) },
    ]),
  )
}

async function loadPaymentMethods(
  platform: Pick<Platform, "batch">,
  ids: string[],
): Promise<Map<string, MethodRow>> {
  if (ids.length === 0) return new Map()
  const list = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT "code" AS "publicId", "enabled" AS "enabled", "name" AS "name"
      FROM "payment_methods" WHERE "code" IN (${list})`),
  ])
  return new Map(
    (rows as unknown as MethodRow[]).map((row) => [
      String(row.publicId),
      { publicId: String(row.publicId), enabled: row.enabled, name: String(row.name) },
    ]),
  )
}

/**
 * Drafts left by the agent in this channel: creations from done, not-undone tool calls whose record
 * is still a draft product or a disabled promotion / payment method. Newest first, capped at 100.
 */
export async function listAgentDrafts(
  platform: Pick<Platform, "batch">,
  channelId: number,
  adminId?: number,
): Promise<AgentDraft[]> {
  const adminFilter = adminId === undefined ? sql`` : sql` AND s."admin_user_id" = ${adminId}`
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT tc."undo" AS "undo", tc."created_at" AS "createdAt",
        s."public_id" AS "sessionId"
      FROM "agent_tool_calls" tc
      JOIN "agent_sessions" s ON s."id" = tc."session_id"
      WHERE s."channel_id" = ${channelId}
        AND tc."status" = 'done'
        AND tc."undone_at" IS NULL
        AND tc."undo" IS NOT NULL${adminFilter}
      ORDER BY tc."created_at" DESC, tc."id" DESC`),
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
    const draft = draftOf(undo)
    if (!draft) continue
    const key = `${draft.kind}:${draft.publicId}`
    if (seen.has(key)) continue
    seen.add(key)
    candidates.push({
      ...draft,
      sessionId: String(row.sessionId),
      createdAt: Number(row.createdAt),
    })
  }
  if (candidates.length === 0) return []

  const ids = (kind: AgentDraftKind) => [
    ...new Set(candidates.filter((c) => c.kind === kind).map((c) => c.publicId)),
  ]
  const [products, promotions, methods] = await Promise.all([
    loadProducts(platform, channelId, ids("product")),
    loadPromotions(platform, ids("promotion")),
    loadPaymentMethods(platform, ids("paymentMethod")),
  ])

  const out: AgentDraft[] = []
  for (const candidate of candidates) {
    if (candidate.kind === "product") {
      const product = products.get(candidate.publicId)
      if (product?.status !== "draft" || product.deletedAt !== null) continue
      out.push({ ...candidate, name: product.name })
    } else if (candidate.kind === "promotion") {
      const promotion = promotions.get(candidate.publicId)
      if (!promotion || promotion.enabled) continue
      out.push({ ...candidate, name: promotion.name })
    } else {
      const method = methods.get(candidate.publicId)
      if (!method || method.enabled) continue
      out.push({ ...candidate, name: method.name })
    }
    if (out.length >= MAX_DRAFTS) break
  }
  return out
}
