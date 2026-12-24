import { priceLists, promotions } from "@openmers/db"
import { and, eq, inArray } from "drizzle-orm"
import { channelLaunches, type LaunchRow, statusOf } from "./read"
import { type LaunchCtx, LaunchError } from "./types"

const overlap = (a: LaunchRow, b: LaunchRow, now: number) =>
  (a.startsAt ?? now) < (b.endsAt ?? Number.POSITIVE_INFINITY) &&
  (b.startsAt ?? now) < (a.endsAt ?? Number.POSITIVE_INFINITY)

/** Refuses a launch with nothing in it, with records that are gone, or that another launch holds. */
export async function assertFree(ctx: LaunchCtx, row: LaunchRow): Promise<void> {
  const { db } = ctx.platform
  const settings = Object.keys(row.theme)
  if (row.promotions.length + row.priceLists.length + settings.length === 0) {
    throw new LaunchError("INVALID_INPUT", "add a change to the launch first")
  }
  const promos = await db
    .select({ id: promotions.publicId })
    .from(promotions)
    .where(inArray(promotions.publicId, row.promotions))
  const lists = await db
    .select({ id: priceLists.publicId, type: priceLists.type, name: priceLists.name })
    .from(priceLists)
    .where(
      and(inArray(priceLists.publicId, row.priceLists), eq(priceLists.channelId, ctx.channel.id)),
    )
  if (promos.length < row.promotions.length || lists.length < row.priceLists.length) {
    throw new LaunchError("CONFLICT", "a promotion or price list of the launch was deleted")
  }
  const base = lists.find((list) => list.type === "base")
  // Outside its dates the shop would have no price at all.
  if (base) throw new LaunchError("INVALID_INPUT", `"${base.name}" holds base prices`)

  // shortcut: read before write, so two launches scheduled in the same moment can share a record;
  // move the check into the update if that ever happens
  for (const other of await channelLaunches(ctx)) {
    const status = statusOf(other, ctx.now)
    if (other.id === row.id || status === "draft" || status === "ended") continue
    const shared =
      row.promotions.some((id) => other.promotions.includes(id)) ||
      row.priceLists.some((id) => other.priceLists.includes(id)) ||
      // Settings that came to stay are the shop's own by now.
      (!(status === "active" && other.endsAt === null) &&
        overlap(row, other, ctx.now) &&
        settings.some((key) => key in other.theme))
    if (shared) {
      throw new LaunchError("CONFLICT", `the launch "${other.name}" already changes the same`)
    }
  }
}
