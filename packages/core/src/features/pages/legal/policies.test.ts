import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { locales } from "../../../lib/locale"
import { getShopPage } from "../../catalogIndex"
import { updateReturnSettings } from "../../fulfillment/returns/settings"
import { updateStoreBrand } from "../../settings"
import { count, pageHarness } from "../__testing__/harness"
import { createPage } from "../createPage"
import { getPage } from "../getPage"
import { assertNotAutomated, automatePolicy, syncAutomatedPolicies } from "./automatedPolicies"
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
        automated: false,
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

  it("shows the starting texts with the shop's settings and leaves the variables in the text", async () => {
    const s = await pageHarness(getDb())
    const find = async (key: string) =>
      need((await legalTemplates(s.ctx)).find((item) => item.key === key))
    expect(await legalTemplates(s.ctx)).toHaveLength(8 * locales.length)
    expect((await find("distance-sales-tr")).previewHtml).toContain("[adres]")
    getDb().exec("UPDATE channels SET statement_name = 'Pamuk <Ltd>' WHERE code = 'main'")
    const agreement = await find("distance-sales-tr")
    expect(agreement.bodyMd).toContain("**Satıcı:** {{seller}}  \n**Adres:** {{address}}")
    expect(agreement.previewHtml).toContain('tabindex="0">Pamuk &lt;Ltd&gt;</span>')
    expect(agreement.previewHtml).toContain('tabindex="0">14</span> gün')
    expect(agreement.previewHtml).toContain("(siparişinizde yazar)")
    // Nothing is set for these, so their lines are left out.
    expect(agreement.previewHtml).not.toContain("MERSİS")
    for (const item of await legalTemplates(s.ctx)) expect(item.previewHtml).not.toContain("{{")
  })

  it("keeps an automated policy equal to our text until somebody writes it by hand", async () => {
    const s = await pageHarness(getDb())
    const role = "returns" as const
    const auto = async () => (await listPolicies(s.ctx)).find((item) => item.role === role)
    await savePolicy(s.ctx, { role, lang: "en", title: "Mine", bodyMd: "Mine" })
    const { publicId } = await automatePolicy(s.ctx, role)
    expect(await auto()).toMatchObject({ automated: true, page: { publicId, live: true } })
    await expect(assertNotAutomated(s.ctx, publicId)).rejects.toMatchObject({ code: "CONFLICT" })

    const body = async () => (await getPage(s.ctx, publicId))?.translations[0]?.bodyMd
    const ours = await body()
    expect(await syncAutomatedPolicies(s.p, s.ctx.now)).toBe(0)
    getDb().exec("UPDATE page_translations SET body_md = 'our older text'")
    expect(await syncAutomatedPolicies(s.p, s.ctx.now)).toBe(1)
    expect(await body()).toBe(ours)

    await savePolicy(s.ctx, { role, lang: "en", title: "Mine", bodyMd: "Mine again" })
    expect(await auto()).toMatchObject({ automated: false })
    await assertNotAutomated(s.ctx, publicId)
    expect(await syncAutomatedPolicies(s.p, s.ctx.now)).toBe(0)
    expect(await body()).toBe("Mine again")
    await expect(automatePolicy(s.ctx, "legal-notice")).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
  })

  it("prints today's settings on the page a customer reads", async () => {
    const s = await pageHarness(getDb())
    const { publicId } = await automatePolicy(s.ctx, "returns")
    const slug = (await getPage(s.ctx, publicId))?.translations[0]?.slug ?? ""
    const read = async () => (await getShopPage(s.ctx, slug, s.ctx.now))?.bodyMd ?? ""
    expect(await read()).toContain("within 14 days")
    const set = { ...s.ctx, channelId: s.ctx.channel.id }
    await updateReturnSettings(set, {
      maxDays: 30,
      customerCanRequest: false,
      rules: { restockingPercent: 10, shippingFee: 0, finalSaleTag: "" },
    })
    const actor = { type: "admin" as const, id: 1 }
    await updateStoreBrand(s.p, s.ctx.channel.id, { contactEmail: "a@b.co" }, s.ctx.now, actor)
    const text = await read()
    expect(text).toContain("within 30 days")
    expect(text).toContain("Tell us first: write to a@b.co.")
    expect(text).toContain("we keep 10% of the price of the goods.")
  })
})

function need<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("missing")
  return value
}
