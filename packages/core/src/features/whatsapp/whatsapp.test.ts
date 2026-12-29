import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { runOutboxOnce } from "../../jobs"
import {
  anonymizeCustomer,
  exportCustomerData,
  mergeCustomers,
  whatsappConsent,
} from "../customers"
import {
  createCampaign,
  createCampaignHandlers,
  getCampaign,
  previewCampaignRecipients,
  queueCampaign,
  sendCampaignTest,
} from "../emailCampaigns"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import { numberOf, whatsappSetup } from "./__testing__/setup"
import { saysStop } from "./incoming"
import { disconnectWhatsapp, whatsappCode, whatsappStatus } from "./index"

const HOUR = 3_600_000
const blocks = [
  { type: "text" as const, html: "<h2>Spring</h2><p>Hi {{first_name}}, see <b>this</b></p>" },
  { type: "button" as const, label: "Shop", url: "/c/spring" },
]

it("takes only a whole STOP for one", () => {
  for (const text of ["STOP", "stop.", " Dur ", "İPTAL", "iptal!", "ÇIK", "çık", "إيقاف", "إلغاء"])
    expect(saysStop(text), text).toBe(true)
  for (const text of ["do not stop", "durum ne?", "", "👍"])
    expect(saysStop(text), text).toBe(false)
})

describeOnTargets("WhatsApp", (getDb) => {
  it("links a number, says how it is doing and lets go of it", async () => {
    const t = await whatsappSetup(getDb)
    const status = () => whatsappStatus(t.platform, t.channelId)
    expect(await status()).toMatchObject({ state: "off" })
    await expect(t.connect("owa_wrong_key")).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(t.connect(undefined, "http://wa.example")).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    expect(await status()).toMatchObject({ state: "off" })

    expect(await t.connect()).toMatchObject({ state: "waiting", hears: true })
    expect(t.server.name).toMatch(/^openmers-[a-zA-Z0-9-]+$/)
    expect(await whatsappCode(t.platform, t.channelId)).toMatch(/^data:image\/png/)
    await expect(t.connect()).rejects.toMatchObject({ code: "INVALID_STATE" })
    t.server.status = "ready"
    expect(await status()).toMatchObject({ state: "on", phone: "+905550000000" })
    t.server.down = true
    expect(await status()).toMatchObject({ state: "error" })
    t.server.down = false
    expect(one(t.db, "SELECT group_concat(url) FROM whatsapp_connections")).toBe(
      "https://wa.example",
    )

    await disconnectWhatsapp(t.ctx)
    expect(t.server.status).toBe("gone")
    expect(await status()).toMatchObject({ state: "off" })
    expect(one(t.db, "SELECT count(*) FROM secrets WHERE key LIKE 'whatsapp.%'")).toBe(0)
  })

  it("sends a campaign only to those who agreed to WhatsApp, once, and stops at STOP", async () => {
    const t = await whatsappSetup(getDb, 4)
    const made = await createCampaign(t.platform, {
      name: "Spring",
      channel: "whatsapp",
      blocks,
      channelId: t.channelId,
      now: NOW,
    })
    const ref = { channelId: t.channelId, publicId: made.publicId }
    const queue = () => queueCampaign(t.platform, ref, NOW, t.delivery)
    await expect(queue()).rejects.toThrow("Connect WhatsApp first")
    await t.connect()
    t.server.status = "ready"
    await expect(queue()).rejects.toThrow("agreed to messages on WhatsApp")
    for (const n of [1, 2, 3]) await t.agree(n)
    // A dead mailbox does not matter here.
    run(t.db, "UPDATE customers SET email_bounced_at = 1, first_name = 'Ada' WHERE id = ?", t.id(1))
    t.server.unknown.add("905551110002")
    expect(await previewCampaignRecipients(t.platform, ref, NOW)).toMatchObject({
      count: 3,
      sample: [numberOf(1), numberOf(2), numberOf(3)],
    })

    await queue()
    // Said after it was queued, by an id of WhatsApp's own instead of the number.
    expect(await t.write("905551110003@c.us", "Dur")).toBe(true)
    const handlers = createCampaignHandlers(t.delivery)
    const tick = async () => {
      while ((await runOutboxOnce(t.platform, handlers, { now: NOW, limit: 50 })).claimed > 0);
    }
    await tick()
    run(t.db, "UPDATE outbox SET status = 'pending' WHERE event = 'email_campaign.send'")
    await tick()
    expect(t.server.sent).toEqual([
      {
        chatId: "905551110001@c.us",
        text: expect.stringMatching(
          /^\*Spring\*\n+Hi Ada, see \*this\*\n+Shop: https:\/\/shop\.example\/c\/spring\?utm_source=whatsapp&utm_campaign=Spring\n\nReply STOP/,
        ),
      },
    ])
    expect(t.sent).toEqual([])
    expect(await getCampaign(t.platform, ref)).toMatchObject({ sentCount: 1 })
    expect(one(t.db, "SELECT group_concat(status || recipient) FROM whatsapp_sends")).toBe(
      "sent***01,no_account***02",
    )

    const test = (phone?: string) =>
      sendCampaignTest(t.platform, ref, { email: "me@shop.example", phone }, t.delivery)
    expect(await test("+905559999999")).toEqual({ status: "sent" })
    await expect(test()).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })

  it("believes only its own server and finds the number behind an id", async () => {
    const t = await whatsappSetup(getDb)
    await t.connect()
    await t.agree(1)
    const agreed = async () => (await whatsappConsent(t.platform, t.id(1)))?.granted
    expect(await t.write("905551110001@c.us", "STOP", "forged")).toBe(false)
    await t.write("905551110001@c.us", "please do not stop")
    expect(await agreed()).toBe(true)
    await t.write("77@lid", "stop")
    expect(await whatsappConsent(t.platform, t.id(1))).toMatchObject({
      granted: false,
      source: "reply",
    })
  })

  it("starts an automation for whom its messages reach", async () => {
    const t = await whatsappSetup(getDb, 3)
    await t.connect()
    t.server.status = "ready"
    const message = {
      channel: "whatsapp" as const,
      active: true,
      waitHours: 0,
      orderNumber: null,
      unlessOrdered: false,
      subject: "",
      previewText: "",
      blocks,
    }
    await t.on("welcome", { messages: [message] })
    t.consent(1, NOW + 1)
    await t.agree(2, NOW + 1)
    expect(await t.at(NOW + HOUR)).toEqual([])
    expect(t.server.sent.map((one) => one.chatId)).toEqual(["905551110002@c.us"])
    expect(one(t.db, "SELECT count(*) FROM automation_runs")).toBe(1)
    expect(one(t.db, "SELECT count(*) FROM automation_sends")).toBe(1)
  })

  it("keeps the number only as long as the customer", async () => {
    const t = await whatsappSetup(getDb)
    const { channelId, platform } = t
    run(t.db, "INSERT OR IGNORE INTO customer_channels SELECT id, ?, 1 FROM customers", channelId)
    await t.agree(1)
    await mergeCustomers(platform, {
      keepPublicId: "cus_mail2",
      mergePublicId: "cus_mail1",
      channelId,
      now: NOW,
    })
    const copy = await exportCustomerData(platform, { customerId: t.id(2), channelId, now: NOW })
    expect(copy?.whatsappConsents).toMatchObject([{ phone: numberOf(1), granted: true }])
    await anonymizeCustomer(platform, { customerPublicId: "cus_mail2", channelId, now: NOW })
    expect(one(t.db, "SELECT group_concat(granted || phone) FROM whatsapp_consents")).toBe("0")
  })
})
