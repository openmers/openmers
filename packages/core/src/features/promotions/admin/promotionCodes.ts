import { promotions } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { enqueueStatement } from "../../outbox"
import { oneTimeCode } from "../queries/promotionCodes"
import { classifyPromotionMiss, promotionChangedJob, promotionExistsGuard } from "./statements"
import { auditActorOf, type PromotionAdminCtx, PromotionAdminError } from "./types"

export const PROMOTION_CODES_MAX = 1000
// without the letters and digits people mix up when they type a code
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

const randomPart = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (byte) => LETTERS[byte % 32]).join("")

/** Adds random codes that each work once; from then on the promotion needs a code. */
export async function createPromotionCodes(
  ctx: PromotionAdminCtx,
  input: { publicId: string; count: number; prefix?: string },
): Promise<{ codes: string[] }> {
  const { platform: p, now } = ctx
  if (!Number.isSafeInteger(input.count) || input.count < 1 || input.count > PROMOTION_CODES_MAX) {
    throw new PromotionAdminError("INVALID_INPUT", `count must be 1 to ${PROMOTION_CODES_MAX}`)
  }
  const prefix = oneTimeCode(input.prefix ?? "")
  // a chance repeat inside one call falls to the set; against stored codes the unique index refuses
  const codes = new Set<string>()
  while (codes.size < input.count) codes.add(prefix + randomPart())
  const guard = promotionExistsGuard(input.publicId)
  const results = await p.atomic([
    sqlStatement(sql`INSERT INTO "promotion_codes" ("promotion_id", "code", "created_at")
      SELECT p."id", j."value", ${now} FROM "promotions" p, json_each(${JSON.stringify([...codes])}) j
      WHERE p."public_id" = ${input.publicId}`),
    p.db
      .update(promotions)
      .set({ uniqueCodes: true, updatedAt: now })
      .where(eq(promotions.publicId, input.publicId))
      .toSQL(),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "promotions:write",
        entityType: "promotion",
        entityPublicId: input.publicId,
        channelId: ctx.channel.id,
        after: { publicId: input.publicId, codesAdded: codes.size },
        requestId: ctx.requestId,
      },
      now,
      guard,
    ),
    enqueueStatement(p.db, promotionChangedJob(input.publicId, ctx.requestId), now, guard),
  ])
  if (!affected(results, 1)) await classifyPromotionMiss(p.db, input.publicId)
  return { codes: [...codes] }
}

export type PromotionCodesPage = {
  items: { code: string; usedAt: number | null; orderNumber: string | null }[]
  total: number
  used: number
  nextCursor: string | null
}

/** One-time codes in the order they were made, with the order that spent each. */
export async function listPromotionCodes(
  ctx: Pick<PromotionAdminCtx, "platform">,
  input: { publicId: string; cursor?: string; limit?: number },
): Promise<PromotionCodesPage> {
  const limit = input.limit ?? 50
  const after = Number(input.cursor ?? 0)
  if (!Number.isSafeInteger(after)) {
    throw new PromotionAdminError("INVALID_INPUT", "invalid cursor")
  }
  const owner = sql`(SELECT "id" FROM "promotions" WHERE "public_id" = ${input.publicId})`
  const [rows = [], [counts] = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT c."id", c."code", u."created_at" AS "used_at", o."number"
      FROM "promotion_codes" c LEFT JOIN "promotion_usage" u ON u."code_id" = c."id"
      LEFT JOIN "orders" o ON o."id" = u."order_id"
      WHERE c."promotion_id" = ${owner} AND c."id" > ${after} ORDER BY c."id" LIMIT ${limit + 1}`),
    sqlStatement(sql`SELECT count(*) AS "total", count(u."id") AS "used"
      FROM "promotion_codes" c LEFT JOIN "promotion_usage" u ON u."code_id" = c."id"
      WHERE c."promotion_id" = ${owner}`),
  ])
  const page = rows.slice(0, limit)
  return {
    items: page.map((row) => ({
      code: String(row.code),
      usedAt: row.used_at == null ? null : Number(row.used_at),
      orderNumber: row.number == null ? null : String(row.number),
    })),
    total: Number(counts?.total ?? 0),
    used: Number(counts?.used ?? 0),
    nextCursor: rows.length > limit ? String(page.at(-1)?.id) : null,
  }
}
