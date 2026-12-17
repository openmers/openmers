// `blog.comment.pending` fan-out: every active admin who may moderate blog comments in the
// comment's channel gets one `blog_comment_admin` row. The event carries only the comment id and
// channel; the comment is read back here so a moderated or spam comment sends nothing.
import {
  adminRoleAssignments,
  adminUsers,
  blogComments,
  channelDomains,
  postTranslations,
  rolePermissions,
  roles,
} from "@openmers/db"
import { and, eq, isNull, or, sql } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import type { Platform } from "../../../platform"
import { SUPER_ADMIN_ROLE } from "../../auth"
import { buildBlogCommentAdminData } from "../types"
import { buildNotifyStatements } from "./shared"

const PAGES_WRITE = "pages:write"
const EXCERPT_MAX = 200

/** Plain text, collapsed whitespace, at most `EXCERPT_MAX` characters (the template escapes HTML). */
function excerpt(body: string): string {
  const text = body
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  return text.length > EXCERPT_MAX ? `${text.slice(0, EXCERPT_MAX - 3)}...` : text
}

/** Active admins whose role grants `pages:write` (or SuperAdmin) and covers this channel. */
async function moderatorEmails(p: Pick<Platform, "db">, channelId: number): Promise<string[]> {
  const rows = await p.db
    .selectDistinct({ email: adminUsers.email })
    .from(adminUsers)
    .innerJoin(adminRoleAssignments, eq(adminRoleAssignments.adminUserId, adminUsers.id))
    .innerJoin(roles, eq(roles.id, adminRoleAssignments.roleId))
    .leftJoin(
      rolePermissions,
      and(eq(rolePermissions.roleId, roles.id), eq(rolePermissions.permission, PAGES_WRITE)),
    )
    .where(
      and(
        eq(adminUsers.status, "active"),
        or(isNull(adminRoleAssignments.channelId), eq(adminRoleAssignments.channelId, channelId)),
        or(eq(roles.code, SUPER_ADMIN_ROLE), eq(rolePermissions.permission, PAGES_WRITE)),
      ),
    )
  return rows.map((row) => row.email.trim()).filter((email) => email.length > 0)
}

/** Admin SPA is served under `/admin`; use the channel's primary domain when it has one. */
async function commentsLink(p: Pick<Platform, "db">, channelId: number): Promise<string> {
  const [primary] = await p.db
    .select({ domain: channelDomains.domain })
    .from(channelDomains)
    .where(and(eq(channelDomains.channelId, channelId), eq(channelDomains.isPrimary, true)))
    .limit(1)
  return primary ? `https://${primary.domain}/admin/blog/comments` : "/admin/blog/comments"
}

export const blogCommentAdminHandler: JobHandler = async (job, ctx) => {
  const commentPublicId = job.payload.comment
  const channelId = job.payload.channel
  if (typeof commentPublicId !== "string" || commentPublicId.length === 0) return
  if (typeof channelId !== "number" || !Number.isInteger(channelId)) return
  const p = ctx.platform

  const [comment] = await p.db
    .select({
      postId: blogComments.postId,
      authorName: blogComments.authorName,
      body: blogComments.body,
      status: blogComments.status,
    })
    .from(blogComments)
    .where(eq(blogComments.publicId, commentPublicId))
    .limit(1)
  // Spam or already moderated before the job ran never e-mails admins.
  if (comment?.status !== "pending") return

  const [translation] = await p.db
    .select({ title: postTranslations.title })
    .from(postTranslations)
    .where(eq(postTranslations.postId, comment.postId))
    // English first.
    .orderBy(sql`${postTranslations.lang} = 'en' DESC`)
    .limit(1)

  const emails = await moderatorEmails(p, channelId)
  if (emails.length === 0) return

  const data = buildBlogCommentAdminData({
    postTitle: translation?.title ?? commentPublicId,
    authorName: comment.authorName,
    excerpt: excerpt(comment.body),
    link: await commentsLink(p, channelId),
  })

  const statements = (
    await Promise.all(
      emails.map((recipient) =>
        buildNotifyStatements(p, {
          now: ctx.now,
          sourcePublicId: job.publicId,
          type: "blog_comment_admin",
          salesChannelId: channelId,
          lang: "en",
          recipient,
          data,
        }),
      ),
    )
  ).flat()
  if (statements.length > 0) await p.atomic(statements)
}
