import { backInStockSubscriptions as subs } from "@openmers/db"
import { and, eq, isNull, lt, sql } from "drizzle-orm"
import type { Db, Platform } from "../../platform"
import { EMAIL_CONFIRM_TTL_MS } from "../emailConfirm"

/**
 * The owner of the address agreed: every request waiting under it in the channel counts from now on.
 * `false` when there is none (dropped, or unsubscribed since).
 */
export async function confirmBackInStock(
  platform: Pick<Platform, "db" | "atomic">,
  input: { email: string; channelId: number },
  now: number,
): Promise<boolean> {
  const mine = and(eq(subs.email, input.email), eq(subs.channelId, input.channelId))
  await platform.atomic([
    platform.db
      .update(subs)
      .set({ confirmedAt: now })
      .where(and(mine, isNull(subs.confirmedAt)))
      .toSQL(),
  ])
  const [row] = await platform.db.select({ one: sql`1` }).from(subs).where(mine).limit(1)
  return row !== undefined
}

/** Drops requests whose confirmation link has run out. */
export async function dropUnconfirmed(db: Db, now: number): Promise<void> {
  await db
    .delete(subs)
    .where(and(isNull(subs.confirmedAt), lt(subs.createdAt, now - EMAIL_CONFIRM_TTL_MS)))
}
