import { RpcError } from "@openmers/contract/client"
import { createShopApi, getChannelInfo, type ShopClient } from "./api"
import { buildPath, parsePath } from "./routes"
import { copyResponseCookies, type VisitorContext, visitorFrom } from "./visitor"

const DISABLED = "APP_DISABLED"
const RATE_LIMITED = "RATE_LIMITED"

export type BlogCommentItem = { id: string; authorName: string; body: string; dateText: string }
export type BlogCommentsModel = { items: BlogCommentItem[]; notice: string | null }

const NOTICES: Record<string, string> = {
  pending: "Thanks, your comment is pending approval.",
  invalid: "Please add your name and a comment.",
  rate: "Too many comments for now, please try again later.",
  failed: "We could not submit your comment. Please try again.",
}

function formatDate(ms: number, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" }).format(ms)
  } catch {
    return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(ms)
  }
}

/** Approved comments when enabled; null when the channel has comments turned off. */
export async function loadBlogComments(
  api: ShopClient,
  postId: string,
  lang: string,
  searchParams: URLSearchParams,
): Promise<BlogCommentsModel | null> {
  let items: BlogCommentItem[]
  try {
    const page = await api.blogComments.list({ postId })
    items = page.items.map((item) => ({
      id: item.id,
      authorName: item.authorName,
      body: item.body,
      dateText: formatDate(item.createdAt, lang),
    }))
  } catch (error) {
    if (error instanceof RpcError && error.code === DISABLED) return null
    throw error
  }
  const code = searchParams.get("comment") ?? ""
  const notice = Object.hasOwn(NOTICES, code) ? (NOTICES[code] ?? null) : null
  return { items, notice }
}

export type BlogCommentPostContext = VisitorContext & {
  request: { method: string; headers: Headers; formData: () => Promise<FormData> }
  url: URL
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name)
  return typeof value === "string" ? value.trim() : ""
}

/** Handles the blog comment form POST; null for every other request. */
export async function handleBlogCommentPost(
  context: BlogCommentPostContext,
): Promise<Response | null> {
  if (context.request.method !== "POST") return null
  const info = await getChannelInfo()
  const parsed = parsePath(context.url.pathname, {
    defaultLang: info.defaultLang,
    langs: info.langs,
  })
  if (!parsed || "redirect" in parsed || parsed.section !== "blog" || !parsed.slug) return null
  const data = await context.request.formData().catch(() => null)
  if (!data || field(data, "action") !== "blogComment") return null

  const postPath = buildPath(
    { lang: parsed.lang, section: "blog", slug: parsed.slug },
    info.defaultLang,
  )
  const postId = field(data, "postId")
  const authorName = field(data, "authorName")
  const authorEmail = field(data, "authorEmail")
  const body = field(data, "body")
  const website = field(data, "website")
  const visitor = visitorFrom(context)
  const api = createShopApi(parsed.lang, visitor)
  let location = `${postPath}?comment=invalid`
  if (postId && authorName && authorName.length <= 100 && body && body.length <= 5000) {
    try {
      await api.blogComments.create({
        postId,
        authorName,
        authorEmail: authorEmail || null,
        body,
        website: website || undefined,
      })
      location = `${postPath}?comment=pending`
    } catch (error) {
      if (error instanceof RpcError && error.code === DISABLED) location = postPath
      else if (error instanceof RpcError && error.code === RATE_LIMITED) {
        location = `${postPath}?comment=rate`
      } else if (error instanceof RpcError && error.code === "INVALID_INPUT") {
        location = `${postPath}?comment=invalid`
      } else location = `${postPath}?comment=failed`
    }
  }
  const headers = new Headers({ location, "cache-control": "no-store" })
  copyResponseCookies(visitor, headers)
  return new Response(null, { status: 303, headers })
}
