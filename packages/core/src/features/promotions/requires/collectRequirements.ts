import { orders } from "@openmers/db"
import { and, eq, ne, sql } from "drizzle-orm"
import {
  type AtomicStatement,
  type BatchRows,
  type Platform,
  sqlStatement,
} from "../../../platform"
import { CUSTOMER_ORDER_COUNT } from "../operations/conditions/firstOrder"
import type { CompiledPromotion } from "../types"

export type RequirementCtx = {
  customerId: number | null
  /** Buyer e-mail (guest checkout); counted together with `customerId` like the reserve guard. */
  email?: string | null
}

/** Usage rows per promotion id for this buyer; read by `applyPromotions` for `perCustomerLimit`. */
export const CUSTOMER_PROMOTION_USES = "customerPromotionUses"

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
      promotions.flatMap((pr) =>
        pr.perCustomerLimit != null ? [...pr.requires, CUSTOMER_PROMOTION_USES] : pr.requires,
      ),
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
