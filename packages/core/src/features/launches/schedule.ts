import { launches } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { priceListTag } from "../cache"
import { PricingError, updatePriceList } from "../pricing"
import { getPromotion, PromotionAdminError, updatePromotion } from "../promotions"
import { launchAudit } from "./audit"
import { assertFree } from "./conflicts"
import { getLaunch, type LaunchRow, loadLaunch, statusOf } from "./read"
import { runDueLaunches } from "./steps"
import { type LaunchCtx, LaunchError, type LaunchView } from "./types"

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

async function mark(
  ctx: LaunchCtx,
  row: LaunchRow,
  set: Partial<typeof launches.$inferInsert>,
  action: string,
) {
  const { platform: p, now } = ctx
  const [changed] = await p.atomic([
    p.db
      .update(launches)
      .set({ ...set, updatedAt: now })
      .where(and(eq(launches.id, row.id), eq(launches.updatedAt, row.updatedAt)))
      .toSQL(),
    launchAudit(ctx, row.publicId, action),
  ])
  if (!changed) throw new LaunchError("CONFLICT", "the launch was changed by someone else")
}

/**
 * Puts a draft on the calendar. Its promotions and price lists get the dates of the launch and wait for
 * them; without a start it goes live at once.
 */
export async function scheduleLaunch(ctx: LaunchCtx, publicId: string): Promise<LaunchView> {
  const row = await loadLaunch(ctx, publicId)
  if (row.scheduled) throw new LaunchError("INVALID_STATE", "the launch is scheduled already")
  if (row.endsAt !== null && row.endsAt <= ctx.now) {
    throw new LaunchError("INVALID_INPUT", "the end is in the past")
  }
  await assertFree(ctx, row)
  const startsAt = Math.max(row.startsAt ?? ctx.now, ctx.now)
  const window = { startsAt, endsAt: row.endsAt }
  try {
    await setDates(ctx, row, { ...window, enabled: true }, window)
  } catch (error) {
    if (error instanceof PricingError || error instanceof PromotionAdminError) {
      throw new LaunchError("CONFLICT", error.message)
    }
    throw error
  }
  await mark(ctx, row, { scheduled: true, startsAt }, "schedule")
  await runDueLaunches(ctx.platform, ctx.now, row.id)
  return getLaunch(ctx, publicId)
}

/** Takes one that has not started off the calendar; its promotions and price lists stay switched off. */
export async function unscheduleLaunch(ctx: LaunchCtx, publicId: string): Promise<LaunchView> {
  const row = await loadLaunch(ctx, publicId)
  if (statusOf(row, ctx.now) !== "scheduled") {
    throw new LaunchError("INVALID_STATE", "only a launch that has not started can become a draft")
  }
  await mark(ctx, row, { scheduled: false }, "unschedule")
  await setDates(
    ctx,
    row,
    { enabled: false, startsAt: null, endsAt: null },
    // A price list has no switch: one whose time is over is off.
    { startsAt: null, endsAt: ctx.now },
  )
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
