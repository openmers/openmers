// `blog_comment_admin` notification: moderators learn that a blog comment awaits moderation.
// The comment body is plain text and is escaped by the template engine when the HTML part renders.
import { z } from "zod"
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

const en = {
  subject: "New blog comment awaiting moderation",
  html:
    "<p>A new comment on <strong>{{ postTitle }}</strong> is awaiting moderation.</p>" +
    "<p>Author: {{ authorName }}</p>" +
    "<p>{{ excerpt }}</p>" +
    '<p><a href="{{ link }}">Open the comment queue</a></p>',
  text:
    "A new comment on {{ postTitle }} is awaiting moderation.\n\n" +
    "Author: {{ authorName }}\n\n" +
    "{{ excerpt }}\n\n" +
    "Open the comment queue: {{ link }}\n",
}

const tr = {
  subject: "Onay bekleyen yeni blog yorumu",
  html:
    "<p><strong>{{ postTitle }}</strong> yazısına gelen yeni bir yorum onay bekliyor.</p>" +
    "<p>Yazan: {{ authorName }}</p>" +
    "<p>{{ excerpt }}</p>" +
    '<p><a href="{{ link }}">Yorumları açın</a></p>',
  text:
    "{{ postTitle }} yazısına gelen yeni bir yorum onay bekliyor.\n\n" +
    "Yazan: {{ authorName }}\n\n" +
    "{{ excerpt }}\n\n" +
    "Yorumları açın: {{ link }}\n",
}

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
  defaultTemplates: { en, tr },
  sample: blogCommentAdminSample,
} satisfies NotificationTypeDefinition
