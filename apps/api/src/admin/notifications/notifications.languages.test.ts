import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { HOST, harness, setupAndLogin } from "../products/__testing__/harness"

type ListBody = { items: { type: string; lang: string }[] }
type TemplateBody = { subject: string; customized: boolean }

async function body<T>(res: Response): Promise<T> {
  return (await res.json()) as T
}

describe("admin notification languages", () => {
  it("offers the shop's own languages, and mails without a translation in English", async () => {
    const h = await harness()
    const cookie = await setupAndLogin(h)
    h.sqlite.write
      .prepare(
        `UPDATE channels SET langs = '["en","es"]', unpublished_langs = '["he"]' WHERE id = 1`,
      )
      .run()
    const notifications = rpcTestClient(h.app, HOST, cookie).admin.notifications
    const langs = async () => {
      const list = await body<ListBody>(await notifications.list.$post({ json: {} }))
      return list.items.filter((row) => row.type === "order_placed").map((row) => row.lang)
    }
    expect(await langs()).toEqual(["en", "es", "he"])

    const he = { type: "order_placed", lang: "he" } as const
    const read = async () =>
      body<TemplateBody>(await notifications.templates.get.$post({ json: he }))
    expect(await read()).toMatchObject({
      customized: false,
      subject: "Your order {{ number }} is confirmed",
    })
    await notifications.templates.save.$post({
      json: { ...he, subject: "תודה {{ number }}", html: "<p>שלום</p>" },
    })
    expect(await read()).toMatchObject({ customized: true, subject: "תודה {{ number }}" })
    const preview = await body<{ html: string }>(await notifications.preview.$post({ json: he }))
    expect(preview.html).toContain('<html lang="he" dir="rtl">')

    // a removed language stays listed while a text of the shop's own is stored in it
    h.sqlite.write.prepare(`UPDATE channels SET unpublished_langs = '[]' WHERE id = 1`).run()
    expect(await langs()).toEqual(["en", "es", "he"])
  })
})
