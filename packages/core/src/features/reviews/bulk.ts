import { reviews } from "@openmers/db"
import { and, eq, inArray, sql } from "drizzle-orm"
import type { AtomicStatement, Platform } from "../../platform"
import { chunked } from "../../platform"
import { type AuditActor, auditStatement } from "../audit"
import type { ReviewStatus } from "./moderation"
import { assertReviewsEnabled, ReviewError } from "./reviews"

export const BULK_MODERATE_MAX_REVIEWS = 100

export type ModerateReviewsInput = {
  reviewIds: string[]
  status: ReviewStatus
  actor: AuditActor
  now: number
  requestId?: string
}

/**
 * `changed`: status really set (one audit row each, like a single moderation); `unchanged`: already
 * in the requested status; `missing`: unknown review; `skipped`: changed concurrently (`CONFLICT`).
 */
export type ModerateReviewsResult = {
  changed: number
  unchanged: number
  missing: number
  skipped: number
}

/** Sets one status on up to 100 reviews in one atomic batch, one guarded moderation per review. */
export async function moderateReviews(
  platform: Pick<Platform, "db" | "atomic">,
  input: ModerateReviewsInput,
): Promise<ModerateReviewsResult> {
  const ids = [...new Set(input.reviewIds)]
  if (ids.length < 1 || ids.length > BULK_MODERATE_MAX_REVIEWS) {
    throw new ReviewError(
      "INVALID_INPUT",
      `reviewIds must hold 1..${BULK_MODERATE_MAX_REVIEWS} reviews`,
    )
  }
  const db = platform.db
  await assertReviewsEnabled(db)

  const found: { id: number; publicId: string; status: ReviewStatus }[] = []
  for (const chunk of chunked(ids)) {
    const rows = await db
      .select({ id: reviews.id, publicId: reviews.publicId, status: reviews.status })
      .from(reviews)
      .where(inArray(reviews.publicId, chunk))
    found.push(...rows)
  }
  const byPublicId = new Map(found.map((r) => [r.publicId, r]))
  const result: ModerateReviewsResult = { changed: 0, unchanged: 0, missing: 0, skipped: 0 }

  const targets: typeof found = []
  for (const reviewId of ids) {
    const row = byPublicId.get(reviewId)
    if (!row) result.missing++
    else if (row.status === input.status) result.unchanged++
    else targets.push(row)
  }
  if (targets.length === 0) return result

  const statements: AtomicStatement[] = []
  for (const row of targets) {
    statements.push(
      db
        .update(reviews)
        .set({ status: input.status, updatedAt: input.now })
        .where(and(eq(reviews.id, row.id), eq(reviews.status, row.status)))
        .toSQL(),
      auditStatement(
        db,
        {
          actor: input.actor,
          action: "reviews:moderate",
          entityType: "review",
          entityPublicId: row.publicId,
          before: { status: row.status },
          after: { status: input.status },
          requestId: input.requestId,
        },
        input.now,
        sql`EXISTS (SELECT 1 FROM ${reviews} WHERE ${reviews.id} = ${row.id}
          AND ${reviews.status} = ${input.status})`,
      ),
    )
  }
  const results = await platform.atomic(statements)
  for (let i = 0; i < targets.length; i++) {
    if ((results[i * 2] ?? 0) > 0) result.changed++
    else result.skipped++
  }
  return result
}
