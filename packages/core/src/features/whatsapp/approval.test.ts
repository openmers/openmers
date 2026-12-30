import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW } from "../notify/__testing__/notifyHarness"
import { whatsappSetup } from "./__testing__/setup"
import { disconnectWhatsapp, previewWhatsapp } from "./index"

const HOUR = 3_600_000
const blocks = [
  { type: "text" as const, html: "<h2>Spring</h2><p>Hi {{first_name}}, see <b>this</b></p>" },
  { type: "button" as const, label: "Shop", url: "/c/spring" },
]

describeOnTargets("the approval of a WhatsApp text", (getDb) => {
  it("has a text approved once, whoever uses it", async () => {
    const t = await whatsappSetup(getDb)
    await t.connect()
    const look = (now = NOW, said: Parameters<typeof t.submit>[0] = blocks) =>
      previewWhatsapp(t.platform, t.channelId, said, t.delivery.urls, now)
    expect(await look()).toMatchObject({
      text: "*Spring*\nHi Ada, see *this*",
      footer: "Reply STOP to unsubscribe.",
      buttons: ["Shop"],
      problem: null,
      approval: { state: "none" },
    })
    expect(await t.submit(blocks)).toEqual({ state: "pending", reason: null })
    expect(await t.submit(blocks)).toEqual({ state: "pending", reason: null })
    expect(t.meta.templates).toMatchObject([
      {
        name: expect.stringMatching(/^openmers_[a-f0-9]{40}$/),
        language: "en",
        category: "MARKETING",
        components: [
          {
            type: "BODY",
            text: "*Spring*\nHi {{1}}, see *this*",
            example: { body_text: [["Ada"]] },
          },
          { type: "FOOTER" },
          {
            type: "BUTTONS",
            buttons: [
              {
                type: "URL",
                text: "Shop",
                url: "https://shop.example/c/spring?utm_source=whatsapp&utm_campaign={{1}}",
                example: ["https://shop.example/c/spring?utm_source=whatsapp&utm_campaign=test"],
              },
            ],
          },
        ],
      },
    ])
    const [template] = t.meta.templates
    if (template) template.status = "APPROVED"
    expect((await look()).approval.state).toBe("approved")
    // Asked again only after a while; a Meta that is away changes nothing.
    if (template) template.status = "PAUSED"
    expect((await look()).approval.state).toBe("approved")
    t.meta.down = true
    expect((await look(NOW + 2 * HOUR)).approval.state).toBe("approved")
    t.meta.down = false
    expect((await look(NOW + 2 * HOUR)).approval.state).toBe("paused")

    // Connected anew, Meta still knows the text.
    if (template) template.status = "APPROVED"
    await disconnectWhatsapp(t.ctx)
    await t.connect()
    expect((await look()).approval.state).toBe("none")
    expect((await t.submit(blocks)).state).toBe("approved")
    expect(t.meta.templates).toHaveLength(1)
  })

  it("names what WhatsApp would refuse and hands a picture along", async () => {
    const t = await whatsappSetup(getDb)
    await t.connect()
    const text = (html: string) => ({ type: "text" as const, html })
    const button = { type: "button" as const, label: "Shop", url: "/" }
    const image = (name: string) => ({
      type: "image" as const,
      src: t.platform.storage.url(`public/${name}`),
      alt: "",
      url: "",
    })
    for (const [said, why] of [
      [[button], "needs a text"],
      [[text("a".repeat(1100))], "too long"],
      [[text("Hello {{first_name}}!")], "start or end"],
      [[text("<b>{{first_name}}</b>, hello")], "start or end"],
      [[text("Hello"), button, button, button], "two buttons"],
      [[text("Hello"), { ...button, label: "a".repeat(41) }], "40 characters"],
      [[text("Hello"), { ...button, url: "mailto:a@b.co" }], "web page"],
      [[text("Hello"), image("a.webp")], "JPEG and PNG"],
      [[text("Hello"), image("missing.png")], "files of the shop"],
    ] as const)
      await expect(t.submit(said), why).rejects.toThrow(why)
    expect(t.meta.templates).toEqual([])
    // Products may stand last: a word follows them.
    const products = { type: "products" as const, pick: { from: "newest" as const }, count: 2 }
    expect((await t.submit([text("New"), products])).state).toBe("pending")
    t.meta.templates.length = 0
    await t.platform.storage.put("public/a.png", new Uint8Array([1, 2, 3]))
    expect((await t.submit([text("Hello"), image("a.png")])).state).toBe("pending")
    expect(t.meta).toMatchObject({
      uploads: 1,
      templates: [{ components: [{ format: "IMAGE" }, {}, {}] }],
    })
  })
})
