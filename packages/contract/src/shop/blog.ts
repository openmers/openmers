import { z } from "zod"
import { procedure } from "../shared/procedure"
import { shownFieldSchema } from "../shared/shownField"

// Storefront blog (02-katalog §4): published, dated posts and their tags, per channel + language.

const slug = z.string().min(1).max(200)
const alternateSchema = z.object({ lang: z.string(), slug: z.string() })

export const shopPostTag = z.object({ name: z.string(), slug: z.string() })

/** Cover image of a post: only the ready URL leaves the API, never the storage key. */
export const shopCover = z.object({ url: z.string(), alt: z.string().optional() })

export const shopPost = z.object({
  publicId: z.string(),
  title: z.string(),
  excerpt: z.string().nullable(),
  bodyMd: z.string(),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  robots: z.string().nullable(),
  slug: z.string(),
  authorName: z.string().nullable(),
  commentsEnabled: z.boolean(),
  publishedAt: z.number().int(),
  updatedAt: z.number().int(),
  tags: z.array(shopPostTag),
  alternates: z.array(alternateSchema),
  cover: shopCover.nullable(),
  /** Public custom fields that are filled in. */
  fields: z.array(shownFieldSchema),
})

export const shopPostListItem = z.object({
  title: z.string(),
  excerpt: z.string().nullable(),
  slug: z.string(),
  publishedAt: z.number().int(),
  tags: z.array(shopPostTag),
  cover: shopCover.nullable(),
})

export const shopPostPage = z.object({
  items: z.array(shopPostListItem),
  nextCursor: z.string().nullable(),
})

export const shopPostTagDetail = z.object({
  publicId: z.string(),
  name: z.string(),
  slug: z.string(),
  alternates: z.array(alternateSchema),
})

const cursor = z.string().max(512).optional()
const limit = z.number().int().min(1).max(100).optional()

export const shopBlog = {
  /** One published post; unknown slug 404. */
  post: procedure.input(z.object({ slug })).output(shopPost),
  /** Newest published posts, optionally filtered by tag slug. */
  posts: procedure
    .input(z.object({ tag: z.string().max(200).optional(), cursor, limit }))
    .output(shopPostPage),
  /** Tag heading (name + alternates) for a tag with published posts; unknown 404. */
  postTag: procedure.input(z.object({ slug })).output(shopPostTagDetail),
}

export const shopPostComment = z.object({
  id: z.string(),
  authorName: z.string(),
  body: z.string(),
  createdAt: z.number().int(),
})

const postId = z.string().min(1).max(64)

export const shopBlogComments = {
  list: procedure.input(z.object({ postId })).output(z.object({ items: z.array(shopPostComment) })),
  create: procedure
    .input(
      z.object({
        postId,
        authorName: z.string().min(1).max(100),
        authorEmail: z.string().max(254).optional().nullable(),
        body: z.string().min(1).max(5000),
        website: z.string().max(200).optional(),
      }),
    )
    .output(z.object({ id: z.string(), status: z.enum(["pending", "spam"]) })),
}
