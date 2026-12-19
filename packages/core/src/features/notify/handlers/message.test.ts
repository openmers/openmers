import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { base, NOW, run } from "../__testing__/notifyHarness"
import { renderMessage } from "./message"

describeOnTargets("renderMessage stored body", (getDb) => {
  it("derives the text part from a custom body, keeps links readable and appends the footer", async () => {
    const { s, db, platform } = base(getDb)
    run(
      db,
      `INSERT INTO notification_templates (type, channel, sales_channel_id, lang, subject, body,
         created_at, updated_at)
       VALUES ('order_delivered', 'email', ?, 'en', 'Custom {{ number }}',
         '<p>Custom body for {{ customerName }}</p><p><a href="https://shop.test/o/1">Open order</a></p>',
         ?, ?)`,
      s.channel,
      NOW,
      NOW,
    )

    const rendered = await renderMessage(platform, {
      type: "order_delivered",
      lang: "en",
      salesChannelId: s.channel,
      data: { number: "ORD-9", customerName: "Ada", lines: [] },
      footer: { html: "<p>Unsubscribe</p>", text: "\nUnsubscribe" },
    })

    expect(rendered.text).toContain("Custom body for Ada")
    expect(rendered.text).toContain("Open order (https://shop.test/o/1)")
    expect(rendered.text).not.toContain("has been delivered")
    expect(rendered.text.endsWith("Unsubscribe")).toBe(true)
  })
  it("strips line breaks injected into the subject through data", async () => {
    const { s, platform } = base(getDb)
    const rendered = await renderMessage(platform, {
      type: "order_delivered",
      lang: "en",
      salesChannelId: s.channel,
      data: { number: "ORD-9\r\nBcc: evil@example.test", customerName: "Ada", lines: [] },
    })
    expect(rendered.subject).toBe("Your order ORD-9 Bcc: evil@example.test has been delivered")
  })
})
