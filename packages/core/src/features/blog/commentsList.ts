import { blogComments, postChannels, posts } from "@openmers/db"
import { and, asc, desc, eq, or, sql } from "drizzle-orm"
import { escapeLike } from "../../lib/like"
import type { Platform } from "../../platform"
import {
  assertBlogCommentsEnabled,
  BLOG_COMMENT_LIMITS,
  type BlogCommentStatus,
  livePostId,
} from "./comments"

export type PublicBlogComment = {
  id: string
  authorName: string
  body: string
  createdAt: number
}

export async function listApprovedComments(
  platform: Pick<Platform, "db">,
  input: { channelId: number; postId: string; now?: number },
): Promise<{ items: PublicBlogComment[] }> {
  const db = platform.db
  await assertBlogCommentsEnabled(db, input.channelId)
  const postId = (await livePostId(db, input.channelId, input.postId, input.now ?? Date.now())).id
  const rows = await db
    .select({
      id: blogComments.publicId,
      authorName: blogComments.authorName,
      body: blogComments.body,
      createdAt: blogComments.createdAt,
    })
    .from(blogComments)
    .where(and(eq(blogComments.postId, postId), eq(blogComments.status, "approved")))
    .orderBy(asc(blogComments.createdAt), asc(blogComments.id))
  return { items: rows }
}

export type AdminBlogComment = {
  id: string
  postId: string
  authorName: string
  authorEmail: string | null
  body: string
  status: BlogCommentStatus
  createdAt: number
}

export async function listBlogComments(
  platform: Pick<Platform, "db">,
  input: {
    channelId: number
    status?: BlogCommentStatus
    postId?: string
    q?: string
    /** `false` keeps `q` away from author e-mails (the caller may not read them). */
    searchEmail?: boolean
    cursor?: string | null
    limit?: number
  },
): Promise<{ items: AdminBlogComment[]; nextCursor: string | null }> {
  const db = platform.db
  await assertBlogCommentsEnabled(db, input.channelId)
  const limit = Math.min(Math.max(Math.trunc(input.limit ?? 20), 1), BLOG_COMMENT_LIMITS.page)
  const term = input.q?.trim().slice(0, 100)
  const pattern = term ? `%${escapeLike(term)}%` : null
  const after = input.cursor
    ? sql`(${blogComments.createdAt}, ${blogComments.id}) < (SELECT c.created_at, c.id FROM ${blogComments} c WHERE c.public_id = ${input.cursor})`
    : undefined
  const rows = await db
    .select({
      id: blogComments.publicId,
      postId: posts.publicId,
      authorName: blogComments.authorName,
      authorEmail: blogComments.authorEmail,
      body: blogComments.body,
      status: blogComments.status,
      createdAt: blogComments.createdAt,
    })
    .from(blogComments)
    .innerJoin(posts, eq(posts.id, blogComments.postId))
    .innerJoin(
      postChannels,
      and(eq(postChannels.postId, posts.id), eq(postChannels.channelId, input.channelId)),
    )
    .where(
      and(
        input.status ? eq(blogComments.status, input.status) : undefined,
        input.postId ? eq(posts.publicId, input.postId) : undefined,
        pattern
          ? or(
              sql`${blogComments.authorName} LIKE ${pattern} ESCAPE '\\'`,
              input.searchEmail === false
                ? undefined
                : sql`${blogComments.authorEmail} LIKE ${pattern} ESCAPE '\\'`,
              sql`${blogComments.body} LIKE ${pattern} ESCAPE '\\'`,
            )
          : undefined,
        after,
      ),
    )
    .orderBy(desc(blogComments.createdAt), desc(blogComments.id))
    .limit(limit + 1)
  const items = rows.slice(0, limit)
  return { items, nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null }
}
