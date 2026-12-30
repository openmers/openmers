import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { ANONYMOUS_ACTOR } from "../../ctx"
import { runOutboxOnce } from "../../jobs"
import { automationSetup } from "../automations/__testing__/setup"
import {
  createUnsubscribeSigner,
  phoneConsent,
  recordPhoneConsent,
  unsubscribe,
} from "../customers"
import { previewSms, smsCount } from "../messages"
import type { DeliveryOptions, SmsSender } from "../notify"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import {
  createCampaign,
  createCampaignHandlers,
  getCampaign,
  previewCampaignRecipients,
  queueCampaign,
  sendCampaignTest,
} from "./index"

const HOUR = 3_600_000
const blocks = [
  {
    type: "text" as const,
    html: "<h2>Spring</h2><p>Hi {{first_name}}, see <b>this</b> – “₺1.950,00”…</p>",
  },
  { type: "image" as const, src: "/media/a.gif", alt: "", url: "" },
  { type: "button" as const, label: "Shop", url: "/c/spring" },
]
const numberOf = (n: number) => `+90555111000${n}`

it("counts what a text is charged as", () => {
  expect(smsCount("a".repeat(160))).toBe(1)
  expect(smsCount("a".repeat(161))).toBe(2)
  expect(smsCount(`ş${"a".repeat(155)}`)).toBe(2)
  expect(smsCount(`👍${"a".repeat(69)}`)).toBe(2)
})

describeOnTargets("marketing by SMS", (getDb) => {
  const setup = async (customers: number) => {
    const t = await automationSetup(getDb, customers)
    const signer = createUnsubscribeSigner("test-secret")
    const got: Parameters<SmsSender["send"]>[0][] = []
    const app: { sender: SmsSender | null } = {
      sender: {
        marketing: true,
        send: async (message) => {
          got.push(message)
          return message.to === numberOf(3) ? { rejected: "blocked" } : { providerId: "m-1" }
        },
      },
    }
    // the automations of the setup read the same object
    const delivery: DeliveryOptions = Object.assign(t.delivery, {
      unsubscribe: signer,
      sms: async () => app.sender,
    })
    const ctx = { platform: t.platform, now: NOW, requestId: "", actor: ANONYMOUS_ACTOR }
    const id = (n: number) =>
      Number(one(t.db, `SELECT id FROM customers WHERE public_id = 'cus_mail${n}'`))
    const agree = (n: number, now = NOW) =>
      recordPhoneConsent(
        { ...ctx, now },
        { customerId: id(n), channel: "sms", granted: true, phone: numberOf(n), source: "account" },
      )
    return { ...t, ctx, signer, got, app, delivery, id, agree }
  }

  it("sends a campaign only to those who agreed to SMS, once, with a link that ends it", async () => {
    const t = await setup(4)
    const made = await createCampaign(t.platform, {
      name: "Spring sale",
      channel: "sms",
      blocks,
      channelId: t.channelId,
      now: NOW,
    })
    const ref = { channelId: t.channelId, publicId: made.publicId }
    const queue = () => queueCampaign(t.platform, ref, NOW, t.delivery)
    const { sender } = t.app
    // the module of a server sends order messages only
    t.app.sender = { send: async () => ({ providerId: "x" }) }
    await expect(queue()).rejects.toThrow("set up an app that sends SMS first")
    t.app.sender = sender
    await expect(queue()).rejects.toThrow("agreed to marketing by SMS")
    for (const n of [1, 2, 3]) await t.agree(n)
    // a yes to WhatsApp is none to SMS
    await recordPhoneConsent(t.ctx, {
      customerId: t.id(4),
      channel: "whatsapp",
      granted: true,
      phone: numberOf(4),
      source: "account",
    })
    run(t.db, "UPDATE customers SET first_name = 'Ada' WHERE id = ?", t.id(1))
    expect(await previewCampaignRecipients(t.platform, ref, NOW)).toMatchObject({
      count: 3,
      sample: [numberOf(1), numberOf(2), numberOf(3)],
    })
    await queue()
    const token = await t.signer.signCustomer("cus_mail2")
    await unsubscribe(t.ctx, t.signer, `${token}x`)
    expect((await phoneConsent(t.platform, t.id(2), "sms"))?.granted).toBe(true)
    await unsubscribe(t.ctx, t.signer, token)
    expect(await phoneConsent(t.platform, t.id(2), "sms")).toMatchObject({
      granted: false,
      source: "unsubscribe",
    })

    const handlers = createCampaignHandlers(t.delivery)
    const tick = async () => {
      while ((await runOutboxOnce(t.platform, handlers, { now: NOW, limit: 50 })).claimed > 0);
    }
    await tick()
    run(
      t.db,
      "UPDATE outbox SET status = 'pending' WHERE event = 'email_campaign.send' AND id = (SELECT min(id) FROM outbox WHERE event = 'email_campaign.send')",
    )
    await tick()
    expect(t.got.map(({ to, kind }) => [to, kind])).toEqual([
      [numberOf(1), "marketing"],
      [numberOf(3), "marketing"],
    ])
    const text = t.got[0]?.text ?? ""
    expect(text).toMatch(/^Spring\s+Hi Ada, see this - "1\.950,00 TL"\.\.\.\s+Shop: https:/)
    expect(text).toContain("utm_source=sms&utm_campaign=Spring%20sale")
    expect(text).toContain(`token=${await t.signer.signCustomer("cus_mail1")}`)
    expect(await getCampaign(t.platform, ref)).toMatchObject({
      status: "sent",
      sentCount: 1,
      // the refused number; whoever took their yes back was not handed out at all
      skippedCount: 1,
    })

    const test = (phone?: string) =>
      sendCampaignTest(t.platform, ref, { email: "me@shop.example", phone }, t.delivery)
    expect(await test("+905559999999")).toEqual({ status: "sent" })
    await expect(test()).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })

  it("starts an automation for a new yes and refuses a text that is too long", async () => {
    const t = await setup(2)
    const message = {
      channel: "sms" as const,
      active: true,
      waitHours: 0,
      orderNumber: null,
      unlessOrdered: false,
      subject: "",
      previewText: "",
      blocks,
    }
    const long = [{ type: "text" as const, html: `<p>${"a".repeat(900)}</p>` }]
    const { problem } = await previewSms(t.platform, t.channelId, long, t.delivery)
    expect(problem).toBe("the text is too long for an SMS")
    await expect(t.on("welcome", { messages: [{ ...message, blocks: long }] })).rejects.toThrow(
      "too long",
    )
    await t.on("welcome", { messages: [message] })
    t.consent(1, NOW + 1)
    await t.agree(2, NOW + 1)
    await t.at(NOW + HOUR)
    await t.at(NOW + 2 * HOUR)
    expect(t.got.map(({ to }) => to)).toEqual([numberOf(2)])
    expect(one(t.db, "SELECT count(*) FROM automation_sends")).toBe(1)
  })
})
