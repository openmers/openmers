import { describe, expect, it } from "vitest"
import { toPost, toPostCard, toPostTag } from "./presentBlog"

type PostArg = Parameters<typeof toPost>[0]
type CardArg = Parameters<typeof toPostCard>[0]

const TAG = { name: "News", slug: "news" }

function post(overrides: Partial<PostArg> = {}): PostArg {
  return {
    publicId: "post_1",
    title: "Hello",
    bodyMd: "**hi**",
    cover: { url: "https://cdn.test/c.jpg", alt: null },
    excerpt: null,
    seoTitle: null,
    seoDescription: null,
    robots: null,
    authorName: null,
    commentsEnabled: true,
    publishedAt: 1,
    updatedAt: 2,
    tags: [TAG],
    alternates: [{ lang: "tr", slug: "merhaba" }],
    ...overrides,
  } as PostArg
}

function card(overrides: Partial<CardArg> = {}): CardArg {
  return {
    title: "Hello",
    excerpt: "x",
    slug: "hello",
    publishedAt: 1,
    tags: [TAG],
    cover: null,
    ...overrides,
  } as CardArg
}

describe("toPost", () => {
  it("falls back to the title when the cover has no alt text", () => {
    expect(toPost(post(), "en", "en").cover).toEqual({
      url: "https://cdn.test/c.jpg",
      alt: "Hello",
    })
    const withAlt = post({ cover: { url: "u", alt: "Cover" } } as Partial<PostArg>)
    expect(toPost(withAlt, "en", "en").cover?.alt).toBe("Cover")
    expect(toPost(post({ cover: null } as Partial<PostArg>), "en", "en").cover).toBeNull()
  })

  it("renders Markdown and builds localized tag links", () => {
    const model = toPost(post(), "tr", "en")
    expect(model.html).toContain("<strong>hi</strong>")
    expect(model.tags).toEqual([{ name: "News", href: "/tr/blog/etiket/news" }])
    expect(model.hreflang).toEqual([{ lang: "tr", slug: "merhaba" }])
    expect(toPost(post(), "en", "en").tags[0]?.href).toBe("/blog/tag/news")
  })
})

describe("toPostCard", () => {
  it("builds the href per language without a prefix for the default language", () => {
    expect(toPostCard(card(), "en", "en").href).toBe("/blog/hello")
    expect(toPostCard(card(), "de", "en").href).toBe("/de/blog/hello")
    expect(toPostCard(card({ slug: "a b" }), "EN", "en").href).toBe("/blog/a%20b")
  })

  it("uses alt ?? title for the cover", () => {
    const cover = { url: "u", alt: null } as unknown as CardArg["cover"]
    expect(toPostCard(card({ cover }), "en", "en").cover).toEqual({ url: "u", alt: "Hello" })
    const empty = { url: "u", alt: "" } as unknown as CardArg["cover"]
    // `??` keeps an empty alt (decorative image) instead of replacing it with the title.
    expect(toPostCard(card({ cover: empty }), "en", "en").cover?.alt).toBe("")
  })
})

describe("toPostTag", () => {
  it("keeps the name and alternates", () => {
    const alternates = [{ lang: "en", slug: "news" }]
    expect(toPostTag({ name: "News", alternates } as Parameters<typeof toPostTag>[0])).toEqual({
      name: "News",
      hreflang: alternates,
    })
  })
})
