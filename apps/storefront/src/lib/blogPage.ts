import { RpcError } from "@openmers/contract/client"
import type { ShopClient } from "./api"
import { type BlogCommentsModel, loadBlogComments } from "./blogComments"
import { htmlToText } from "./htmlText"
import { type PostCardModel, type PostModel, toPost, toPostCard, toPostTag } from "./presentBlog"
import { type Alternate, buildPath } from "./routes"

type Info = { defaultLang: string; langs: string[] }
type BlogPath = { lang: string; section: "blog"; slug?: string; tag?: string }

export type BlogResult =
  | {
      view: "blog" | "blogTag" | "post"
      post?: PostModel
      comments?: BlogCommentsModel | null
      postCards?: PostCardModel[]
      tagHeading?: string
      title: string
      description: string
      alternates: Alternate[]
      canonicalPath?: string
      nextPagePath?: string
    }
  | { redirect: string }

function notFound(error: unknown): null {
  if (error instanceof RpcError && error.code === "NOT_FOUND") return null
  throw error
}

const sameLang = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

// Mirrors the core post cursor (`<publishedAt|n>:<id>`): a hand-edited `?page=` shows the first page.
const POST_CURSOR = /^(n|\d{1,15}):(\d{1,15})$/

/** Loads the blog index, a tag listing or one post; null keeps the 404/redirect lookup path. */
export async function loadBlog(
  api: ShopClient,
  parsed: BlogPath,
  info: Info,
  canonicalPath: string | undefined,
  page: string | undefined,
  searchParams: URLSearchParams = new URLSearchParams(),
): Promise<BlogResult | null> {
  const { lang } = parsed
  const cursor = page && POST_CURSOR.test(page) ? page : undefined
  if (parsed.tag) {
    const tagData = await api.catalog.postTag({ slug: parsed.tag }).then((res) => res, notFound)
    if (!tagData) {
      const resolved = await api.catalog
        .resolveSlug({ slug: parsed.tag, kind: "postTag" })
        .catch(() => null)
      if (resolved && resolved.slug !== parsed.tag) {
        return {
          redirect: buildPath({ lang, section: "blog", tag: resolved.slug }, info.defaultLang),
        }
      }
      return null
    }
    const model = toPostTag(tagData)
    const list = await api.catalog.posts({ tag: parsed.tag, cursor, limit: 24 })
    const alternates = model.hreflang.map((h) => ({
      lang: h.lang,
      path: buildPath({ lang: h.lang, section: "blog", tag: h.slug }, info.defaultLang),
    }))
    if (canonicalPath && !alternates.some((a) => sameLang(a.lang, lang))) {
      alternates.push({ lang, path: canonicalPath })
    }
    const basePath = canonicalPath
    const nextPagePath = list.nextCursor
      ? `${basePath}?page=${encodeURIComponent(list.nextCursor)}`
      : undefined
    return {
      view: "blogTag",
      postCards: list.items.map((item) => toPostCard(item, lang, info.defaultLang)),
      tagHeading: model.name,
      title: model.name,
      description: model.name,
      alternates,
      canonicalPath:
        cursor && basePath ? `${basePath}?page=${encodeURIComponent(cursor)}` : basePath,
      nextPagePath,
    }
  }

  if (parsed.slug) {
    const data = await api.catalog.post({ slug: parsed.slug }).then((res) => res, notFound)
    if (!data) {
      const resolved = await api.catalog
        .resolveSlug({ slug: parsed.slug, kind: "post" })
        .catch(() => null)
      if (resolved && resolved.slug !== parsed.slug) {
        return {
          redirect: buildPath({ lang, section: "blog", slug: resolved.slug }, info.defaultLang),
        }
      }
      return null
    }
    const model = toPost(data, lang, info.defaultLang)
    const alternates = model.hreflang.map((h) => ({
      lang: h.lang,
      path: buildPath({ lang: h.lang, section: "blog", slug: h.slug }, info.defaultLang),
    }))
    if (canonicalPath && !alternates.some((a) => sameLang(a.lang, lang))) {
      alternates.push({ lang, path: canonicalPath })
    }
    const comments = await loadBlogComments(api, data.publicId, lang, searchParams)
    return {
      view: "post",
      post: model,
      comments,
      title: model.seoTitle?.trim() || model.title,
      description: model.seoDescription?.trim() || htmlToText(model.excerpt ?? "") || model.title,
      alternates,
      canonicalPath,
    }
  }

  const list = await api.catalog.posts({ cursor, limit: 24 })
  const alternates = info.langs.map((l) => ({
    lang: l,
    path: buildPath({ lang: l, section: "blog" }, info.defaultLang),
  }))
  const basePath = canonicalPath
  return {
    view: "blog",
    postCards: list.items.map((item) => toPostCard(item, lang, info.defaultLang)),
    title: "Blog",
    description: "Blog",
    alternates,
    canonicalPath: cursor && basePath ? `${basePath}?page=${encodeURIComponent(cursor)}` : basePath,
    nextPagePath: list.nextCursor
      ? `${basePath}?page=${encodeURIComponent(list.nextCursor)}`
      : undefined,
  }
}
