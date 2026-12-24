import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { cursorInputSchema, pageSchema } from "../shared/pagination"

const id = z.string().min(1).max(64)
export const blogCommentStatusSchema = z.enum(["pending", "approved", "spam", "rejected"])
export const blogCommentsSettingsSchema = z.object({
  enabled: z.boolean(),
  commentNotify: z.boolean(),
})

export const adminBlogCommentSchema = z.object({
  id: z.string(),
  postId: z.string(),
  authorName: z.string(),
  authorEmail: z.string().nullable(),
  body: z.string(),
  status: blogCommentStatusSchema,
  createdAt: z.number().int(),
})

export const adminBlogCommentsSettingsGet = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      name: "blog_comments_settings_get",
      summary: "Read whether visitors may comment on blog posts and whether staff are mailed.",
    }),
  )
  .output(blogCommentsSettingsSchema)
export const adminBlogCommentsSettingsUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "write",
      name: "blog_comments_settings_update",
      summary:
        "Turn blog comments on or off (`enabled`) and the staff e-mail about a new comment (`commentNotify`); send both.",
    }),
  )
  .input(blogCommentsSettingsSchema)
  .output(blogCommentsSettingsSchema)

export const adminBlogCommentsList = adminProcedure("pages:read")
  .meta(
    agentTool({
      risk: "read",
      name: "blog_comments_list",
      summary:
        "List blog comments of the channel, newest first; filter by status, post or text search.",
    }),
  )
  .input(
    cursorInputSchema.extend({
      status: blogCommentStatusSchema.optional(),
      postId: z.string().min(1).max(64).optional(),
      q: z.string().trim().max(100).optional(),
    }),
  )
  .output(pageSchema(adminBlogCommentSchema))

export const adminBlogCommentsModerate = adminProcedure("pages:write")
  .meta(
    agentTool({
      risk: "write",
      name: "blog_comments_moderate",
      summary: "Set a blog comment's status: approved publishes it, others hide it.",
    }),
  )
  .input(z.object({ id, status: blogCommentStatusSchema }))
  .output(z.object({ id: z.string(), status: blogCommentStatusSchema, changed: z.boolean() }))

export const adminBlogComments = {
  settings: {
    get: adminBlogCommentsSettingsGet,
    update: adminBlogCommentsSettingsUpdate,
  },
  list: adminBlogCommentsList,
  moderate: adminBlogCommentsModerate,
}
