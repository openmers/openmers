import { scheduledRuns } from "@openmers/db"
import { and, desc, eq } from "drizzle-orm"
import type { Platform } from "../../../platform"

/** Clock (`started_at`) of the task's latest finished run, `null` when it never finished. */
export async function lastDoneRunAt(p: Pick<Platform, "db">, task: string): Promise<number | null> {
  const [row] = await p.db
    .select({ startedAt: scheduledRuns.startedAt })
    .from(scheduledRuns)
    .where(and(eq(scheduledRuns.task, task), eq(scheduledRuns.status, "done")))
    .orderBy(desc(scheduledRuns.startedAt))
    .limit(1)
  return row?.startedAt ?? null
}
