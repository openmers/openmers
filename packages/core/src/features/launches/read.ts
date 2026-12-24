import { launches, priceLists, promotions } from "@openmers/db"
import { and, desc, eq, inArray } from "drizzle-orm"
import { inChunks } from "../../platform"
import { type LaunchCtx, LaunchError, type LaunchStatus, type LaunchView } from "./types"

export type LaunchRow = typeof launches.$inferSelect

export function statusOf(row: LaunchRow, now: number): LaunchStatus {
  if (!row.scheduled) return "draft"
  if (row.endsAt !== null && row.endsAt <= now) return "ended"
  return row.startsAt !== null && row.startsAt > now ? "scheduled" : "active"
}

async function views(ctx: LaunchCtx, rows: LaunchRow[]): Promise<LaunchView[]> {
  const { db } = ctx.platform
  const [promos, lists] = await Promise.all([
    inChunks([...new Set(rows.flatMap((row) => row.promotions))], (ids) =>
      db
        .select({ publicId: promotions.publicId, name: promotions.name })
        .from(promotions)
        .where(inArray(promotions.publicId, ids)),
    ),
    inChunks([...new Set(rows.flatMap((row) => row.priceLists))], (ids) =>
      db
        .select({ publicId: priceLists.publicId, name: priceLists.name })
        .from(priceLists)
        .where(inArray(priceLists.publicId, ids)),
    ),
  ])
  const names = new Map([...promos, ...lists].map((record) => [record.publicId, record.name]))
  const named = (ids: string[]) =>
    ids.map((publicId) => ({ publicId, name: names.get(publicId) ?? null }))
  return rows.map((row) => ({
    publicId: row.publicId,
    name: row.name,
    status: statusOf(row, ctx.now),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    promotions: named(row.promotions),
    priceLists: named(row.priceLists),
    theme: row.theme,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }))
}

export const channelLaunches = (ctx: LaunchCtx): Promise<LaunchRow[]> =>
  ctx.platform.db
    .select()
    .from(launches)
    .where(eq(launches.channelId, ctx.channel.id))
    .orderBy(desc(launches.createdAt), desc(launches.id))
    .limit(200)

export async function loadLaunch(ctx: LaunchCtx, publicId: string): Promise<LaunchRow> {
  const [row] = await ctx.platform.db
    .select()
    .from(launches)
    .where(and(eq(launches.publicId, publicId), eq(launches.channelId, ctx.channel.id)))
  if (!row) throw new LaunchError("NOT_FOUND", "launch not found")
  return row
}

/** Newest first; the 200 latest of the channel. */
export async function listLaunches(ctx: LaunchCtx): Promise<LaunchView[]> {
  return views(ctx, await channelLaunches(ctx))
}

export async function getLaunch(ctx: LaunchCtx, publicId: string): Promise<LaunchView> {
  const [view] = await views(ctx, [await loadLaunch(ctx, publicId)])
  return view as LaunchView
}
