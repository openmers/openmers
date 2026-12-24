import { products } from "@openmers/db"
import { and, eq, isNull, lte, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { auditStatement } from "../../audit"
import { enqueueStatement } from "../../outbox"
import { productVersionGuard, reindexJob } from "./statements"

// shortcut: 100 products per five-minute sweep; loop here when shops launch more at one moment.
const PER_RUN = 100

/** Makes the drafts whose `publish_at` has come active; a product edited meanwhile waits for the next run. */
export async function publishDueProducts(
  p: Pick<Platform, "db" | "atomic">,
  now: number,
): Promise<number> {
  const due = await p.db
    .select({ publicId: products.publicId, version: products.version })
    .from(products)
    .where(
      and(lte(products.publishAt, now), eq(products.status, "draft"), isNull(products.deletedAt)),
    )
    .orderBy(products.publishAt)
    .limit(PER_RUN)
  for (const { publicId, version } of due) {
    const guard = productVersionGuard(publicId, version)
    await p.atomic([
      auditStatement(
        p.db,
        {
          actor: { type: "system" },
          action: "products:write",
          entityType: "product",
          entityPublicId: publicId,
          after: { publicId, version: version + 1, status: "active", scheduled: true },
        },
        now,
        guard,
      ),
      enqueueStatement(p.db, reindexJob(publicId, undefined), now, guard),
      p.db
        .update(products)
        .set({
          status: "active",
          publishAt: null,
          version: sql`${products.version} + 1`,
          updatedAt: now,
        })
        .where(and(eq(products.publicId, publicId), eq(products.version, version)))
        .toSQL(),
    ])
  }
  return due.length
}
