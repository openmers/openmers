import { pages, posts } from "@openmers/db"
import { and, eq, gt, lte } from "drizzle-orm"
import { BLOG, PAGES } from "../features/cache"
import { publishDueProducts } from "../features/catalog"
import type { Platform } from "../platform"

const FIRST_RUN_WINDOW_MS = 86_400_000

/**
 * Products become active at their time. Pages and posts carry their own date and show by themselves; the
 * pages cached before that moment are dropped here. `since` is the previous finished run.
 */
export async function runScheduledPublishing(
  p: Pick<Platform, "db" | "atomic" | "purge">,
  now: number,
  since: number | null,
): Promise<number> {
  const from = since ?? now - FIRST_RUN_WINDOW_MS
  const count = await publishDueProducts(p, now)
  const [page, post] = await Promise.all([
    p.db
      .select({ id: pages.id })
      .from(pages)
      .where(
        and(
          eq(pages.status, "published"),
          gt(pages.publishedAt, from),
          lte(pages.publishedAt, now),
        ),
      )
      .limit(1),
    p.db
      .select({ id: posts.id })
      .from(posts)
      .where(
        and(
          eq(posts.status, "published"),
          gt(posts.publishedAt, from),
          lte(posts.publishedAt, now),
        ),
      )
      .limit(1),
  ])
  const tags = [...(page.length > 0 ? [PAGES] : []), ...(post.length > 0 ? [BLOG] : [])]
  if (tags.length > 0) await p.purge(tags)
  return count
}
