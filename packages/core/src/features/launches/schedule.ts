import { launches } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { priceListTag } from "../cache"
import { PricingError, updatePriceList } from "../pricing"
import { getPromotion, PromotionAdminError, updatePromotion } from "../promotions"
import { launchAudit } from "./audit"
import { assertFree } from "./conflicts"
import { getLaunch, type LaunchRow, loadLaunch, statusOf } from "./read"
import { runDueLaunches } from "./steps"
import { type LaunchCtx, LaunchError, type LaunchFields, type LaunchView } from "./types"

type Dates = { startsAt?: number | null; endsAt?: number | null }

/** Writes the dates onto the promotions and price lists; records deleted since are passed over. */
async function setDates(
  ctx: LaunchCtx,
  row: LaunchRow,
  promotion: Dates & { enabled?: boolean },
  list: Dates,
) {
  for (const publicId of row.promotions) {
    const found = await getPromotion(ctx, publicId)
    if (!found) continue
    await updatePromotion(ctx, { publicId, version: found.version, patch: promotion })
  }
  for (const publicId of row.priceLists) {
    await updatePriceList(ctx, { publicId, patch: list }).catch((error: unknown) => {
      if (!(error instanceof PricingError && error.code === "NOT_FOUND")) throw error
    })
  }
  if (row.priceLists.length > 0) await ctx.platform.purge(row.priceLists.map(priceListTag))
}

/**
 * Changes with every launch of the channel that joins, moves on or leaves the calendar. Read before the
 * check for a free slot and compared in the write, it leaves one winner of two schedules at one moment.
 */
const calendarOf = (row: LaunchRow) => sql<string>`(
  SELECT count(*) || ':' || coalesce(max(updated_at), 0) FROM launches
  WHERE channel_id = ${row.channelId} AND scheduled = 1 AND id <> ${row.id})`

async function readCalendar(ctx: LaunchCtx, row: LaunchRow): Promise<string> {
  const [found] = await ctx.platform.db
    .select({ calendar: calendarOf(row) })
    .from(launches)
    .where(eq(launches.id, row.id))
  return found?.calendar ?? ""
}

async function mark(
  ctx: LaunchCtx,
  row: LaunchRow,
  set: Partial<typeof launches.$inferInsert>,
  action: string,
  calendar?: string,
) {
  const { platform: p, now } = ctx
  const [changed] = await p.atomic([
    p.db
      .update(launches)
      .set({ ...set, updatedAt: now })
      .where(
        and(
          eq(launches.id, row.id),
          eq(launches.updatedAt, row.updatedAt),
          calendar === undefined ? undefined : sql`${calendarOf(row)} = ${calendar}`,
        ),
      )
      .toSQL(),
    launchAudit(
      ctx,
      row.publicId,
      action,
      sql`EXISTS (SELECT 1 FROM launches WHERE id = ${row.id} AND updated_at = ${now})`,
    ),
  ])
  if (!changed) throw new LaunchError("CONFLICT", "the launch or the calendar was just changed")
}

/** Puts the row back as it was: what followed its change could not be done. */
async function restore(ctx: LaunchCtx, row: LaunchRow) {
  const { name, scheduled, startsAt, endsAt, promotions, priceLists, theme } = row
  await ctx.platform.db
    .update(launches)
    .set({ name, scheduled, startsAt, endsAt, promotions, priceLists, theme })
    .where(eq(launches.id, row.id))
}

/**
 * Takes the place on the calendar first, then gives what the launch holds its dates; without a start, or
 * with one that has passed, they begin now. The dates are many writes, so a failure among them is undone.
 */
async function book(ctx: LaunchCtx, row: LaunchRow, fields: Partial<LaunchFields>, action: string) {
  const next = { ...row, ...fields }
  if (next.endsAt !== null && next.endsAt <= ctx.now) {
    throw new LaunchError("INVALID_INPUT", "the end is in the past")
  }
  const calendar = await readCalendar(ctx, row)
  await assertFree(ctx, next)
  const window = { startsAt: Math.max(next.startsAt ?? ctx.now, ctx.now), endsAt: next.endsAt }
  await mark(ctx, row, { ...fields, scheduled: true, startsAt: window.startsAt }, action, calendar)
  try {
    await setDates(ctx, next, { ...window, enabled: true }, window)
  } catch (error) {
    await restore(ctx, row)
    const { startsAt, endsAt } = row
    const before = { startsAt, endsAt }
    // The first error is the one to report.
    await (row.scheduled ? setDates(ctx, row, before, before) : release(ctx, next)).catch(() => {})
    if (error instanceof PricingError || error instanceof PromotionAdminError) {
      throw new LaunchError("CONFLICT", error.message)
    }
    throw error
  }
}

/** Switches off what waits for a launch that no longer holds it. */
const release = (ctx: LaunchCtx, row: LaunchRow) =>
  setDates(
    ctx,
    row,
    { enabled: false, startsAt: null, endsAt: null },
    // A price list has no switch: one whose time is over is off.
    { startsAt: null, endsAt: ctx.now },
  )

/**
 * Puts a draft on the calendar. Its promotions and price lists get the dates of the launch and wait for
 * them; without a start it goes live at once.
 */
export async function scheduleLaunch(ctx: LaunchCtx, publicId: string): Promise<LaunchView> {
  const row = await loadLaunch(ctx, publicId)
  if (row.scheduled) throw new LaunchError("INVALID_STATE", "the launch is scheduled already")
  await book(ctx, row, {}, "schedule")
  await runDueLaunches(ctx.platform, ctx.now, row.id)
  return getLaunch(ctx, publicId)
}

/** Changes one that waits for its start; what it no longer holds is switched off. */
export async function rescheduleLaunch(ctx: LaunchCtx, row: LaunchRow, fields: LaunchFields) {
  await book(ctx, row, fields, "update")
  await release(ctx, {
    ...row,
    promotions: row.promotions.filter((id) => !fields.promotions.includes(id)),
    priceLists: row.priceLists.filter((id) => !fields.priceLists.includes(id)),
  })
  await runDueLaunches(ctx.platform, ctx.now, row.id)
}

/** Takes one that has not started off the calendar; its promotions and price lists stay switched off. */
export async function unscheduleLaunch(ctx: LaunchCtx, publicId: string): Promise<LaunchView> {
  const row = await loadLaunch(ctx, publicId)
  if (statusOf(row, ctx.now) !== "scheduled") {
    throw new LaunchError("INVALID_STATE", "only a launch that has not started can become a draft")
  }
  await mark(ctx, row, { scheduled: false }, "unschedule")
  await release(ctx, row)
  return getLaunch(ctx, publicId)
}

/** Ends an active launch now, or with `keep` makes its changes stay for good. */
export async function endLaunch(
  ctx: LaunchCtx,
  input: { publicId: string; keep: boolean },
): Promise<LaunchView> {
  const { publicId, keep } = input
  const row = await loadLaunch(ctx, publicId)
  if (statusOf(row, ctx.now) !== "active") {
    throw new LaunchError("INVALID_STATE", "the launch is not active")
  }
  // One that started a moment ago may not have been seen by the job.
  await runDueLaunches(ctx.platform, ctx.now, row.id)
  const started = await loadLaunch(ctx, publicId)
  const endsAt = keep ? null : Math.max(ctx.now, (row.startsAt ?? 0) + 1)
  await mark(ctx, started, { endsAt }, keep ? "keep" : "end")
  await setDates(ctx, row, { endsAt }, { endsAt })
  if (!keep) await runDueLaunches(ctx.platform, endsAt ?? ctx.now, row.id)
  return getLaunch(ctx, publicId)
}

/** Renames a live launch or moves its end; what it changed is live already and stays as it is. */
export async function changeActiveLaunch(ctx: LaunchCtx, row: LaunchRow, fields: LaunchFields) {
  const { name, endsAt } = fields
  if (endsAt !== null && endsAt <= ctx.now) {
    throw new LaunchError("INVALID_INPUT", "the end is in the past")
  }
  if (endsAt === row.endsAt) return mark(ctx, row, { name }, "update")
  const calendar = await readCalendar(ctx, row)
  await assertFree(ctx, { ...row, endsAt })
  // One that started a moment ago may not have been seen by the job.
  await runDueLaunches(ctx.platform, ctx.now, row.id)
  const started = await loadLaunch(ctx, row.publicId)
  await mark(ctx, started, { name, endsAt }, "update", calendar)
  try {
    await setDates(ctx, row, { endsAt }, { endsAt })
  } catch (error) {
    await restore(ctx, started)
    throw error
  }
}
