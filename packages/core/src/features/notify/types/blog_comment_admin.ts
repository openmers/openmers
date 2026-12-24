// `blog_comment_admin` notification: moderators learn that a blog comment awaits moderation.
// The comment body is plain text and is escaped by the template engine when the HTML part renders.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const blogCommentAdminDataSchema = z.object({
  postTitle: z.string(),
  authorName: z.string(),
  excerpt: z.string(),
  link: z.string(),
})

export type BlogCommentAdminData = z.infer<typeof blogCommentAdminDataSchema>

export type BlogCommentAdminSource = {
  postTitle: string
  authorName: string
  excerpt: string
  link: string
}

export function buildBlogCommentAdminData(source: BlogCommentAdminSource): BlogCommentAdminData {
  return {
    postTitle: source.postTitle,
    authorName: source.authorName,
    excerpt: source.excerpt,
    link: source.link,
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_new_blog_comment_awaiting_moderation({}, t),
  html:
    `<p>${m.mail_a_new_comment_on_is_awaiting_moderation({ postTitle: "<strong>{{ postTitle }}</strong>" }, t)}</p>` +
    `<p>${m.mail_author_2({ authorName: "{{ authorName }}" }, t)}</p>` +
    "<p>{{ excerpt }}</p>" +
    `<p><a href="{{ link }}">${m.mail_open_the_comment_queue({}, t)}</a></p>`,
  text:
    `${m.mail_a_new_comment_on_is_awaiting_moderation({ postTitle: "{{ postTitle }}" }, t)}\n\n` +
    `${m.mail_author_2({ authorName: "{{ authorName }}" }, t)}\n\n` +
    "{{ excerpt }}\n\n" +
    `${m.mail_open_the_comment_queue_2({ link: "{{ link }}" }, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `blogCommentAdminDataSchema`. */
export const blogCommentAdminSample: BlogCommentAdminData = {
  postTitle: "Linen care guide",
  authorName: "Ada L.",
  excerpt: "Lovely fabric and a true-to-size fit.",
  link: "https://example.com/admin/blog/comments",
}

export const blogCommentAdminType = {
  code: "blog_comment_admin",
  channels: ["email"] as const,
  dataSchema: blogCommentAdminDataSchema,
  defaultTemplates,
  sample: blogCommentAdminSample,
} satisfies NotificationTypeDefinition
