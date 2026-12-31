import { orders } from "@openmers/db"
import { and, eq, ne, sql } from "drizzle-orm"
import {
  type AtomicStatement,
  type BatchRows,
  type Platform,
  sqlStatement,
} from "../../../platform"
import { CUSTOMER_ORDER_COUNT } from "../operations/conditions/firstOrder"
import { codeHoldsSql, oneTimeCode } from "../queries/promotionCodes"
import type { CompiledPromotion } from "../types"

export type RequirementCtx = {
  customerId: number | null
  /** Buyer e-mail (guest checkout); counted together with `customerId` like the reserve guard. */
  email?: string | null
  cartId?: number
  couponCodes?: readonly string[]
}

/** Usage rows per promotion id for this buyer; read by `applyPromotions` for `perCustomerLimit`. */
export const CUSTOMER_PROMOTION_USES = "customerPromotionUses"

/** Uses of every limited promotion right now: promotion id → count. The compiled rows are kept for a while. */
export const PROMOTION_USED = "promotionUsed"

/** Unspent one-time codes in the cart: promotion id → its `promotion_codes` row. */
export const PROMOTION_CODES = "promotionCodes"
export type OneTimeCode = { id: number; code: string }

type Requirement = {
  /** `null`: no query needed, no value (e.g. guest). */
  query(p: Pick<Platform, "db">, ctx: RequirementCtx): AtomicStatement | null
  read(rows: BatchRows): unknown
}

const REQUIREMENTS: Record<string, Requirement> = {
  // Every channel counts (a returning customer elsewhere is not new); a cancelled order is not a real one.
  [CUSTOMER_ORDER_COUNT]: {
    query: (p, ctx) =>
      ctx.customerId === null
        ? null
        : p.db
            // Raw batch rows are keyed by the SQL column name, so the count needs an explicit alias.
            .select({ n: sql<number>`count(*)`.as("n") })
            .from(orders)
            .where(and(eq(orders.customerId, ctx.customerId), ne(orders.state, "cancelled")))
            .toSQL(),
    read: (rows) => Number(rows[0]?.n ?? 0),
  },
  // Same identity and rows as the per-customer guard in `buildUsageStatements`, so the cart drops a
  // used-up promotion instead of every reservation failing on it.
  [CUSTOMER_PROMOTION_USES]: {
    query: (_p, ctx) => {
      const given = ctx.email?.normalize("NFC").trim().toLowerCase() || null
      if (ctx.customerId === null && given === null) return null
      const email =
        ctx.customerId === null
          ? sql`${given}`
          : sql`COALESCE(${given}, (SELECT "email_normalized" FROM "customers" WHERE "id" = ${ctx.customerId}))`
      return sqlStatement(sql`SELECT "promotion_id", count(*) AS n FROM "promotion_usage"
        WHERE "customer_id" = ${ctx.customerId} OR "email" = ${email} GROUP BY "promotion_id"`)
    },
    read: (rows) => Object.fromEntries(rows.map((r) => [Number(r.promotion_id), Number(r.n)])),
  },
  // What the cart's own open checkout holds does not count, or the discount would leave the page.
  [PROMOTION_USED]: {
    query: (_p, ctx) =>
      sqlStatement(sql`SELECT p."id", p."used" - (SELECT count(*) FROM "promotion_usage" u
          JOIN "checkout_reservations" r ON r."id" = u."reservation_id"
          WHERE u."promotion_id" = p."id" AND u."order_id" IS NULL
            AND r."cart_id" = ${ctx.cartId ?? null}) AS n
        FROM "promotions" p WHERE p."usage_limit" IS NOT NULL AND p."enabled" = 1`),
    read: (rows) => Object.fromEntries(rows.map((r) => [Number(r.id), Number(r.n)])),
  },
  // A code held by the cart's own open checkout still counts, or the discount would leave the page.
  [PROMOTION_CODES]: {
    query: (_p, ctx) => {
      const codes = ctx.couponCodes?.map(oneTimeCode) ?? []
      if (codes.length === 0) return null
      return sqlStatement(sql`SELECT c."promotion_id", min(c."id") AS "id", c."code" FROM "promotion_codes" c
        WHERE c."code" IN (SELECT "value" FROM json_each(${JSON.stringify(codes)})) AND ${codeHoldsSql}
          AND NOT EXISTS (SELECT 1 FROM "promotion_usage" u
            JOIN "checkout_reservations" r ON r."id" = u."reservation_id"
            WHERE u."code_id" = c."id"
              AND (u."order_id" IS NOT NULL OR r."cart_id" IS NOT ${ctx.cartId ?? null}))
        GROUP BY c."promotion_id"`)
    },
    // SQLite takes `code` from the row that `min` picked
    read: (rows) =>
      Object.fromEntries(
        rows.map((r) => [Number(r.promotion_id), { id: Number(r.id), code: String(r.code) }]),
      ),
  },
}

export type CollectedRequirements = {
  /** Queries to add to the cart data `batch` (no extra round trip). */
  queries: AtomicStatement[]
  /** Converts the rows of these queries in the `batch` result (in the same order) into `PromoCart.data`. */
  read(rows: readonly BatchRows[]): Record<string, unknown>
}

/**
 * Collects the `requires` keys of promotion conditions (08-promosyon §2): at most one query per key,
 * all of them go into the caller's cart data `batch`. An unknown key is an error.
 */
export function collectRequirements(
  p: Pick<Platform, "db">,
  promotions: readonly CompiledPromotion[],
  ctx: RequirementCtx,
): CollectedRequirements {
  const keys = [
    ...new Set(
      promotions.flatMap((pr) => [
        ...pr.requires,
        ...(pr.perCustomerLimit != null ? [CUSTOMER_PROMOTION_USES] : []),
        ...(pr.usageLimit != null ? [PROMOTION_USED] : []),
        ...(pr.uniqueCodes ? [PROMOTION_CODES] : []),
      ]),
    ),
  ].sort()
  const planned: { key: string; req: Requirement }[] = []
  const queries: AtomicStatement[] = []
  for (const key of keys) {
    const req = REQUIREMENTS[key]
    if (!req) throw new Error(`unknown promotion requirement: ${key}`)
    const q = req.query(p, ctx)
    if (q === null) continue
    planned.push({ key, req })
    queries.push(q)
  }
  return {
    queries,
    read: (rows) =>
      Object.fromEntries(planned.map(({ key, req }, i) => [key, req.read(rows[i] ?? [])])),
  }
}
