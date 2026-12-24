import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { count, pageHarness } from "../__testing__/harness"
import { createPage } from "../createPage"
import { getPage } from "../getPage"
import { listPolicies, removePolicy, savePolicy } from "./policies"
import { getShopLegalPages } from "./shopLegalPages"
import { legalTemplates } from "./templates"

describeOnTargets("written policies", (getDb) => {
  it("makes and publishes the page on the first save, then edits one language of it", async () => {
    const s = await pageHarness(getDb())
    const role = "pre-information" as const
    const first = await savePolicy(s.ctx, { role, lang: "en", title: "Before", bodyMd: "Text" })
    const links = await getShopLegalPages(s.ctx, s.ctx.now)
    expect(links).toEqual([{ role, title: "Before", slug: "before" }])

    const second = await savePolicy(s.ctx, {
      role,
      lang: "tr",
      title: "Ön bilgi",
      bodyMd: "Metin",
      version: first.version,
    })
    expect(second.publicId).toBe(first.publicId)
    const page = await getPage(s.ctx, first.publicId)
    expect(page?.translations.map(({ lang, bodyMd }) => [lang, bodyMd])).toEqual([
      ["en", "Text"],
      ["tr", "Metin"],
    ])
    expect(count(getDb(), "pages")).toBe(1)
    await expect(
      savePolicy(s.ctx, { role, lang: "en", title: "Old", bodyMd: "x", version: first.version }),
    ).rejects.toMatchObject({ code: "CONFLICT" })
  })

  it("keeps the other policies when one is saved or removed", async () => {
    const s = await pageHarness(getDb())
    const save = (role: "terms" | "returns") =>
      savePolicy(s.ctx, { role, lang: "en", title: role, bodyMd: "Text" })
    await save("terms")
    const returns = await save("returns")
    await removePolicy(s.ctx, "terms")
    const set = (await listPolicies(s.ctx)).filter(({ page }) => page)
    expect(set).toEqual([
      {
        role: "returns",
        required: false,
        page: { publicId: returns.publicId, version: 0, title: "returns", live: true },
      },
    ])
    // The removed one is still an ordinary page.
    expect(count(getDb(), "pages", "deleted_at IS NULL")).toBe(2)
  })

  it("asks a Turkish shop for the texts the law wants", async () => {
    const s = await pageHarness(getDb())
    const ctx = { ...s.ctx, channel: { ...s.ctx.channel, defaultLang: "tr" } }
    const required = (await listPolicies(ctx)).filter((item) => item.required)
    expect(required.map(({ role }) => role)).toEqual([
      "privacy",
      "returns",
      "distance-sales",
      "pre-information",
    ])
  })

  it("does not call a draft page live", async () => {
    const s = await pageHarness(getDb())
    const page = await createPage(s.ctx, { translations: [{ lang: "en", title: "Draft" }] })
    getDb()
      .prepare(
        `INSERT INTO settings (scope, scope_id, key, value, created_at, updated_at)
         VALUES ('global', 0, 'legal.pages', ?, 1, 1)`,
      )
      .run(JSON.stringify({ privacy: page.publicId }))
    const privacy = (await listPolicies(s.ctx)).find(({ role }) => role === "privacy")
    expect(privacy?.page).toMatchObject({ title: "Draft", live: false })
  })

  it("fills the starting texts with the shop's settings and brackets the rest", async () => {
    const s = await pageHarness(getDb())
    const find = async (key: string) =>
      (await legalTemplates(s.ctx)).find((item) => item.key === key)?.bodyMd ?? ""
    expect(await legalTemplates(s.ctx)).toHaveLength(16)
    expect(await find("distance-sales-tr")).toContain("[şirket unvanı]")
    getDb().exec("UPDATE channels SET statement_name = 'Pamuk Ltd. Şti.' WHERE code = 'main'")
    const agreement = await find("distance-sales-tr")
    expect(agreement).toContain("**Satıcı:** Pamuk Ltd. Şti.  \n**Adres:** [adres]")
    expect(agreement).toContain("itibaren 14 gün")
    for (const { bodyMd } of await legalTemplates(s.ctx)) expect(bodyMd).not.toContain("{{")
  })
})
