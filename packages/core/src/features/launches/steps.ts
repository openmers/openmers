import { launches, themeSettings } from "@openmers/db"
import { and, eq, isNotNull, isNull, lte, or, sql } from "drizzle-orm"
import type { Platform } from "../../platform"
import { PAGES, priceListTag, SHELL } from "../cache"
import { themeOverlay } from "../themes"
import type { LaunchRow } from "./read"

type P = Pick<Platform, "db" | "atomic" | "purge">

/** Tries again when the theme settings were saved between reading and writing them. */
const TRIES = 3

/**
 * The start or the end of a launch: its theme settings go in or come back out, and pages cached with the
 * other prices are dropped. Runs once per launch: the row and the settings change in one transaction.
 */
async function step(p: P, row: LaunchRow, end: boolean, now: number): Promise<void> {
  const done = end ? launches.endedAt : launches.startedAt
  for (let attempt = 1; ; attempt++) {
    const values = end ? (row.themeBefore ?? {}) : row.theme
    const overlay =
      Object.keys(values).length > 0
        ? await themeOverlay(p, {
            channelId: row.channelId,
            values,
            // What somebody changed since the start stays changed.
            ...(end ? { expected: row.theme } : {}),
            now,
          })
        : null
    const unchanged = overlay
      ? sql`EXISTS (SELECT 1 FROM ${themeSettings} WHERE ${themeSettings.channelId} = ${row.channelId}
            AND ${themeSettings.themeId} = ${overlay.themeId}
            AND ${themeSettings.version} = ${overlay.version})`
      : undefined
    const [marked] = await p.atomic([
      p.db
        .update(launches)
        .set(
          end
            ? { endedAt: now, updatedAt: now }
            : { startedAt: now, themeBefore: overlay?.before ?? null, updatedAt: now },
        )
        .where(and(eq(launches.id, row.id), isNull(done), unchanged))
        .toSQL(),
      ...(overlay?.statements ?? []),
    ])
    if (marked) break
    const [current] = await p.db.select({ done }).from(launches).where(eq(launches.id, row.id))
    if (!current || current.done !== null) return
    if (attempt === TRIES) throw new Error(`theme settings kept changing: ${row.publicId}`)
  }
  await p.purge([SHELL, PAGES, ...row.priceLists.map(priceListTag)])
}

/** Does the starts and ends that are due; `id` limits it to one launch. Returns how many it did. */
export async function runDueLaunches(p: P, now: number, id?: number): Promise<number> {
  const only = id === undefined ? undefined : eq(launches.id, id)
  const starting = await p.db
    .select()
    .from(launches)
    .where(
      and(
        eq(launches.scheduled, true),
        isNull(launches.endedAt),
        isNull(launches.startedAt),
        lte(launches.startsAt, now),
        // One that ended before the job saw it changed nothing.
        or(isNull(launches.endsAt), sql`${launches.endsAt} > ${now}`),
        only,
      ),
    )
  for (const row of starting) await step(p, row, false, now)
  const ending = await p.db
    .select()
    .from(launches)
    .where(
      and(
        eq(launches.scheduled, true),
        isNull(launches.endedAt),
        isNotNull(launches.startedAt),
        lte(launches.endsAt, now),
        only,
      ),
    )
  for (const row of ending) await step(p, row, true, now)
  return starting.length + ending.length
}
