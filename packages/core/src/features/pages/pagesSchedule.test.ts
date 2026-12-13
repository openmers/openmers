import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { getShopPage, resolvePageSlug, sitemap } from "../catalogIndex"
import { resolveTargets } from "../catalogIndex/queries/menu/targets"
import { NOW, pageHarness } from "./__testing__/harness"
import { createPage } from "./createPage"
import { getPage } from "./getPage"
import { setLegalRoleAssignment } from "./legal/legalRoleAssignment"
import { getShopLegalPages } from "./legal/shopLegalPages"
import { listPages } from "./listPages"
import { updatePage } from "./updatePage"

const HOUR = 3_600_000

describeOnTargets("page publish date", (getDb) => {
  it("stamps the first publish and keeps an explicit date", async () => {
    const s = await pageHarness(getDb())
    const draft = await createPage(s.ctx, { translations: [{ lang: "en", title: "Draft" }] })
    expect((await getPage(s.ctx, draft.publicId))?.publishedAt).toBeNull()
    await updatePage(s.ctx, {
      publicId: draft.publicId,
      version: 0,
      patch: { status: "published" },
    })
    expect((await getPage(s.ctx, draft.publicId))?.publishedAt).toBe(NOW)

    const dated = await createPage(s.ctx, {
      status: "published",
      publishedAt: NOW + HOUR,
      translations: [{ lang: "en", title: "Dated" }],
    })
    expect((await getPage(s.ctx, dated.publicId))?.publishedAt).toBe(NOW + HOUR)
    const listed = (await listPages(s.ctx)).items.find((i) => i.publicId === dated.publicId)
    expect(listed?.publishedAt).toBe(NOW + HOUR)

    const cleared = { publicId: dated.publicId, version: 0, patch: { publishedAt: null } }
    await updatePage(s.ctx, cleared)
    expect((await getPage(s.ctx, dated.publicId))?.publishedAt).toBe(NOW)
  })

  it("hides a future-dated page on every public read until its time", async () => {
    const s = await pageHarness(getDb())
    const shop = { platform: s.p, channel: s.channelA, lang: "en" }
    const created = await createPage(s.ctx, {
      status: "published",
      publishedAt: NOW + HOUR,
      translations: [{ lang: "en", title: "Terms", slug: "terms" }],
    })
    await updatePage(s.ctx, {
      publicId: created.publicId,
      version: 0,
      translations: [{ lang: "en", title: "Terms", slug: "terms-of-sale" }],
      patch: {},
    })
    await setLegalRoleAssignment(s.ctx, { terms: created.publicId })
    const menu = (now: number) =>
      resolveTargets(
        s.p.db,
        {
          url: new Set(),
          collection: new Set(),
          product: new Set(),
          page: new Set([created.publicId]),
          post: new Set(),
        },
        s.channelA.id,
        ["en"],
        "en",
        "en",
        now,
      )

    const before = NOW
    expect(await getShopPage(shop, "terms-of-sale", before)).toBeNull()
    expect(await resolvePageSlug(shop, "terms", before)).toBeNull()
    expect((await sitemap(shop, { type: "pages", lang: "en" }, before)).items).toEqual([])
    expect((await menu(before)).page.size).toBe(0)
    expect(await getShopLegalPages(shop, before)).toEqual([])

    const after = NOW + 2 * HOUR
    expect((await getShopPage(shop, "terms-of-sale", after))?.title).toBe("Terms")
    expect(await resolvePageSlug(shop, "terms", after)).toEqual({ slug: "terms-of-sale" })
    expect((await sitemap(shop, { type: "pages", lang: "en" }, after)).items).toHaveLength(1)
    expect((await menu(after)).page.size).toBe(1)
    expect((await getShopLegalPages(shop, after)).map((link) => link.slug)).toEqual([
      "terms-of-sale",
    ])
  })
})
