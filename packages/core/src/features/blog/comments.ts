import { type blogCommentStatuses, blogComments, postChannels, posts } from "@openmers/db"
import { and, eq, isNull, lte, sql } from "drizzle-orm"
import { DomainError, registerDomainStatus } from "../../errors"
import type { Platform } from "../../platform"
import { type AuditActor, auditStatement } from "../audit"
import { insertWithPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { enqueueStatement } from "../outbox"
import { getBlogCommentsSettings } from "./commentsSettings"

export const BLOG_COMMENT_LIMITS = { authorName: 100, authorEmail: 254, body: 5000, page: 50 }

export type BlogCommentStatus = (typeof blogCommentStatuses)[number]

export type BlogCommentErrorCode = "APP_DISABLED" | "NOT_FOUND" | "INVALID_INPUT" | "CONFLICT"

const COMMENT_STATUS = {
  APP_DISABLED: 404,
  NOT_FOUND: 404,
  INVALID_INPUT: 400,
  CONFLICT: 409,
} as const satisfies Record<BlogCommentErrorCode, number>
registerDomainStatus(COMMENT_STATUS)

export class BlogCommentError extends DomainError<BlogCommentErrorCode> {
  constructor(
    readonly code: BlogCommentErrorCode,
    message: string,
  ) {
    super(message, COMMENT_STATUS[code])
  }
}
/** Plain text only; strips tags until stable so nested fragments cannot reassemble one. */
export function stripHtml(value: string): string {
  let out = value
  for (let prev = ""; prev !== out; ) {
    prev = out
    out = out.replace(/<[a-z!/?][^>]*>/gi, "")
  }
  return out.replace(/<[a-z!/?][\s\S]*$/i, "").trim()
}
const BANNED_WORDS = ["viagra", "casino", "porn", "payday loan", "crypto giveaway"]

/** > 2 links, a banned word, or a filled honeypot marks the comment as spam. */
export function isSpamComment(body: string, honeypot?: string | null): boolean {
  if (honeypot?.trim()) return true
  const links = body.match(/https?:\/\/|www\./gi)?.length ?? 0
  if (links > 2) return true
  const lower = body.toLowerCase()
  return BANNED_WORDS.some((word) => lower.includes(word))
}
export async function assertBlogCommentsEnabled(
  db: Parameters<typeof getBlogCommentsSettings>[0],
  channelId: number,
) {
  if (!(await getBlogCommentsSettings(db, channelId)).enabled) {
    throw new BlogCommentError("APP_DISABLED", "blog comments are not enabled")
  }
}
export async function livePostId(
  db: Platform["db"],
  channelId: number,
  publicId: string,
  now: number,
) {
  const [row] = await db
    .select({ id: posts.id, commentsEnabled: posts.commentsEnabled })
    .from(posts)
    .innerJoin(
      postChannels,
      and(eq(postChannels.postId, posts.id), eq(postChannels.channelId, channelId)),
    )
    .where(
      and(
        eq(posts.publicId, publicId),
        eq(posts.status, "published"),
        isNull(posts.deletedAt),
        lte(posts.publishedAt, now),
      ),
    )
    .limit(1)
  if (!row) throw new BlogCommentError("NOT_FOUND", "post not found")
  return row
}
function clean(value: string | null | undefined, field: string, max: number, required: boolean) {
  const v = stripHtml(value ?? "")
  if (required && !v) throw new BlogCommentError("INVALID_INPUT", `${field} is required`)
  if (v.length > max) throw new BlogCommentError("INVALID_INPUT", `${field} is longer than ${max}`)
  return v
}
export type SubmitCommentInput = {
  channelId: number
  postId: string
  authorName: string
  authorEmail?: string | null
  body: string
  honeypot?: string | null
}
export async function submitComment(
  platform: Pick<Platform, "db" | "atomic">,
  input: SubmitCommentInput,
  now: number,
): Promise<{ id: string; status: "pending" | "spam" }> {
  const db = platform.db
  const settings = await getBlogCommentsSettings(db, input.channelId)
  if (!settings.enabled) {
    throw new BlogCommentError("APP_DISABLED", "blog comments are not enabled")
  }
  const authorName = clean(input.authorName, "authorName", BLOG_COMMENT_LIMITS.authorName, true)
  const body = clean(input.body, "body", BLOG_COMMENT_LIMITS.body, true)
  const authorEmail = clean(
    input.authorEmail,
    "authorEmail",
    BLOG_COMMENT_LIMITS.authorEmail,
    false,
  )
  if (authorEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authorEmail)) {
    throw new BlogCommentError("INVALID_INPUT", "authorEmail is invalid")
  }
  const post = await livePostId(db, input.channelId, input.postId, now)
  if (!post.commentsEnabled) {
    throw new BlogCommentError("APP_DISABLED", "blog comments are closed for this post")
  }
  const postId = post.id
  const status = isSpamComment(body, input.honeypot) ? "spam" : "pending"
  const id = await insertWithPublicId(
    platform,
    (publicId) => {
      const statements = [
        db
          .insert(blogComments)
          .values({
            publicId,
            postId,
            authorName,
            authorEmail: authorEmail || null,
            body,
            status,
            createdAt: now,
          })
          .toSQL(),
      ]
      // Spam is never announced; the notify preference is read in the same request.
      if (status === "pending" && settings.commentNotify) {
        statements.push(
          enqueueStatement(
            db,
            {
              kind: "event",
              event: "blog.comment.pending",
              payload: { comment: publicId, channel: input.channelId },
            },
            now,
          ),
        )
      }
      return statements
    },
    { prefix: PUBLIC_ID_PREFIXES.blog_comments },
  )
  return { id, status }
}
export async function moderateBlogComment(
  platform: Pick<Platform, "db" | "atomic">,
  input: {
    channelId: number
    commentId: string
    status: BlogCommentStatus
    actor: AuditActor
    now: number
    requestId?: string
  },
): Promise<{ id: string; status: BlogCommentStatus; changed: boolean }> {
  const db = platform.db
  await assertBlogCommentsEnabled(db, input.channelId)
  const [row] = await db
    .select({ id: blogComments.id, status: blogComments.status })
    .from(blogComments)
    .innerJoin(posts, eq(posts.id, blogComments.postId))
    .innerJoin(
      postChannels,
      and(eq(postChannels.postId, posts.id), eq(postChannels.channelId, input.channelId)),
    )
    .where(eq(blogComments.publicId, input.commentId))
    .limit(1)
  if (!row) throw new BlogCommentError("NOT_FOUND", "comment not found")
  if (row.status === input.status) {
    return { id: input.commentId, status: row.status, changed: false }
  }
  const guard = and(eq(blogComments.id, row.id), eq(blogComments.status, row.status))
  const [updated] = await platform.atomic([
    db.update(blogComments).set({ status: input.status }).where(guard).toSQL(),
    auditStatement(
      db,
      {
        actor: input.actor,
        action: "blogComments:moderate",
        entityType: "blog_comment",
        entityPublicId: input.commentId,
        before: { status: row.status },
        after: { status: input.status },
        requestId: input.requestId,
      },
      input.now,
      sql`EXISTS (SELECT 1 FROM ${blogComments} WHERE ${blogComments.id} = ${row.id}
        AND ${blogComments.status} = ${input.status})`,
    ),
  ])
  if (!updated) throw new BlogCommentError("CONFLICT", "comment changed, reload and retry")
  return { id: input.commentId, status: input.status, changed: true }
}
