import { type StoreAppSeen, storeAppDrafts } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { Platform } from "../../platform"
import type { StoreAppCtx } from "./types"

/** Keeps what the draft's page showed in a browser. */
export async function reportSeen(
  ctx: StoreAppCtx,
  publicId: string,
  report: Omit<StoreAppSeen, "at">,
): Promise<void> {
  await ctx.platform.atomic([
    ctx.platform.db
      .update(storeAppDrafts)
      .set({ seen: { ...report, at: ctx.now } })
      .where(
        and(
          eq(storeAppDrafts.publicId, publicId),
          eq(storeAppDrafts.status, "open"),
          eq(storeAppDrafts.revision, report.revision),
        ),
      )
      .toSQL(),
  ])
}

/** The last report of an open draft; `null` when there is none for the files it has now. */
export async function readSeen(
  p: Pick<Platform, "db">,
  publicId: string,
): Promise<StoreAppSeen | null> {
  const [row] = await p.db
    .select({ seen: storeAppDrafts.seen, revision: storeAppDrafts.revision })
    .from(storeAppDrafts)
    .where(and(eq(storeAppDrafts.publicId, publicId), eq(storeAppDrafts.status, "open")))
    .limit(1)
  return row?.seen?.revision === row?.revision ? (row?.seen ?? null) : null
}
