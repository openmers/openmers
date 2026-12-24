import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import type { Platform } from "../../../platform"
import {
  base,
  enqueueOrderPlaced,
  eventJob,
  handlerFor,
  NOW,
  notifyJob,
  run,
} from "../__testing__/notifyHarness"
import { createNotifyHandlers } from "."
import { namedSender, renderMessage } from "./message"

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
  it("writes to a buyer in any language the shop has a text in, else in English", async () => {
    const { s, db, platform, orderPublicId } = base(getDb)
    run(db, "UPDATE orders SET lang = 'es'")
    const sent: { subject: string; html: string }[] = []
    const email = {
      send: async (mail: { subject: string; html: string }) => {
        sent.push(mail)
        return { providerId: "m1" }
      },
    }
    const handlers = createNotifyHandlers({ email: email as never, from: "shop@example.com" })
    const ctx = { platform: platform as Platform, now: NOW }
    await enqueueOrderPlaced(platform as Platform, "evt_placed", orderPublicId)
    await handlerFor(handlers, "order.placed")(eventJob(db, "order.placed"), ctx)
    const job = notifyJob(db)
    expect(job.payload).toMatchObject({ lang: "es" })
    await handlerFor(handlers, "notify.send")(job, ctx)
    expect(sent[0]?.subject).toMatch(/^Your order .* is confirmed$/)
    expect(sent[0]?.html).toContain('<html lang="en"')

    run(
      db,
      `INSERT INTO notification_templates (type, channel, sales_channel_id, lang, subject, body,
         created_at, updated_at) VALUES ('order_placed', 'email', ?, 'es', 'Pedido {{ number }}',
         '<p>Gracias</p>', 0, 0)`,
      s.channel,
    )
    run(db, "DELETE FROM notification_log")
    await handlerFor(handlers, "notify.send")(job, ctx)
    expect(sent[1]?.subject).toMatch(/^Pedido /)
    expect(sent[1]?.html).toContain('<html lang="es"')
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

it("sends in the shop's name without letting the name break the header", () => {
  expect(namedSender("shop@example.com", "Ada's Shirts")).toBe(`"Ada's Shirts" <shop@example.com>`)
  expect(namedSender("shop@example.com", 'A"\r\nBcc: x@y.z')).toBe(
    '"A Bcc: x@y.z" <shop@example.com>',
  )
  expect(namedSender("Sales <shop@example.com>", "Ada")).toBe("Sales <shop@example.com>")
  expect(namedSender("shop@example.com", null)).toBe("shop@example.com")
})
