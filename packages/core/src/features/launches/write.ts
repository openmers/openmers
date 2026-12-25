import { launches } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { launchAudit } from "./audit"
import { getLaunch, loadLaunch, statusOf } from "./read"
import { changeActiveLaunch, rescheduleLaunch } from "./schedule"
import { type LaunchCtx, LaunchError, type LaunchFields, type LaunchView } from "./types"

function checked(fields: LaunchFields): LaunchFields {
  const name = fields.name.trim()
  if (!name) throw new LaunchError("INVALID_INPUT", "name cannot be empty")
  const { startsAt, endsAt } = fields
  if (startsAt !== null && endsAt !== null && startsAt >= endsAt) {
    throw new LaunchError("INVALID_INPUT", "start must be before end")
  }
  return {
    name,
    startsAt,
    endsAt,
    promotions: [...new Set(fields.promotions)],
    priceLists: [...new Set(fields.priceLists)],
    theme: fields.theme,
  }
}

/** A draft; nothing of it is live before it is scheduled. */
export async function createLaunch(ctx: LaunchCtx, fields: LaunchFields): Promise<LaunchView> {
  const { platform: p, now, channel } = ctx
  const publicId = newPublicId(PUBLIC_ID_PREFIXES.launches)
  await p.atomic([
    p.db
      .insert(launches)
      .values({
        ...checked(fields),
        publicId,
        channelId: channel.id,
        createdAt: now,
        updatedAt: now,
      })
      .toSQL(),
    launchAudit(ctx, publicId, "create"),
  ])
  return getLaunch(ctx, publicId)
}

/** A draft, or one that waits for its start: that one stays on the calendar with the change. A live one takes a name and an end. */
export async function updateLaunch(
  ctx: LaunchCtx,
  input: { publicId: string } & Partial<LaunchFields>,
): Promise<LaunchView> {
  const { publicId, ...patch } = input
  const row = await loadLaunch(ctx, publicId)
  const status = statusOf(row, ctx.now)
  if (status === "ended") throw new LaunchError("INVALID_STATE", "the launch is over")
  if (status === "active" && Object.keys(patch).some((key) => key !== "name" && key !== "endsAt")) {
    throw new LaunchError("INVALID_STATE", "a live launch only takes another name or end")
  }
  const { name, startsAt, endsAt, promotions, priceLists, theme } = row
  const next = checked({ name, startsAt, endsAt, promotions, priceLists, theme, ...patch })
  if (status === "scheduled") {
    await rescheduleLaunch(ctx, row, next)
    return getLaunch(ctx, publicId)
  }
  if (status === "active") {
    await changeActiveLaunch(ctx, row, next)
    return getLaunch(ctx, publicId)
  }
  const { platform: p, now } = ctx
  await p.atomic([
    p.db
      .update(launches)
      .set({ ...next, updatedAt: now })
      .where(and(eq(launches.id, row.id), eq(launches.scheduled, false)))
      .toSQL(),
    launchAudit(ctx, publicId, "update"),
  ])
  return getLaunch(ctx, publicId)
}

/** Drafts and past launches; one that is over leaves nothing behind. */
export async function deleteLaunch(ctx: LaunchCtx, publicId: string): Promise<void> {
  const row = await loadLaunch(ctx, publicId)
  const status = statusOf(row, ctx.now)
  const kept = status === "active" && row.endsAt === null && row.startedAt !== null
  // The job still has to take the theme settings back.
  const unfinished = status === "ended" && row.startedAt !== null && row.endedAt === null
  if (unfinished || (status !== "draft" && status !== "ended" && !kept)) {
    throw new LaunchError("INVALID_STATE", "end the launch before deleting it")
  }
  const { platform: p } = ctx
  await p.atomic([
    p.db.delete(launches).where(eq(launches.id, row.id)).toSQL(),
    launchAudit(ctx, publicId, "delete"),
  ])
}
