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
import { saysStop } from "../messages"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import { numberOf, whatsappSetup } from "./__testing__/setup"
import { disconnectWhatsapp, previewWhatsapp, verifyWhatsappHook, whatsappStatus } from "./index"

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
  it("connects a number, says how it is doing and lets go of it", async () => {
    const t = await whatsappSetup(getDb)
    const status = () => whatsappStatus(t.platform, t.channelId, NOW)
    expect(await status()).toMatchObject({ state: "off" })
    const wrong = { code: "INVALID_INPUT" }
    await expect(t.connect({ token: "another-token-of-them" })).rejects.toMatchObject(wrong)
    await expect(t.connect({ appSecret: "another-app-secret" })).rejects.toThrow("app secret")
    await expect(t.connect({ phoneId: "12345678" })).rejects.toThrow("no such number")
    await expect(t.connect({ accountId: "../me" })).rejects.toMatchObject(wrong)
    expect(await status()).toMatchObject({ state: "off" })

    const phone = "+90 555 000 00 00"
    expect(await t.connect()).toMatchObject({ state: "on", phone, name: "Atölye", hears: true })
    await expect(t.connect()).rejects.toMatchObject({ code: "INVALID_STATE" })
    const check = (token = t.meta.hook?.verify_token ?? "", mode = "subscribe") =>
      verifyWhatsappHook(t.platform, { channel: t.hook(), mode, token, challenge: "1158201444" })
    expect(await check()).toBe("1158201444")
    expect(await check("guess")).toBeNull()
    expect(await check(undefined, "other")).toBeNull()
    t.meta.down = true
    expect(await status()).toMatchObject({ state: "error", phone })
    t.meta.down = false

    await disconnectWhatsapp(t.ctx)
    expect(await status()).toMatchObject({ state: "off" })
    expect(one(t.db, "SELECT count(*) FROM secrets WHERE key LIKE 'whatsapp.%'")).toBe(0)
  })

  it("sends an approved campaign only to those who agreed, once, and stops at STOP", async () => {
    const t = await whatsappSetup(getDb, 4)
    const made = await createCampaign(t.platform, {
      name: "Spring sale",
      channel: "whatsapp",
      blocks,
      channelId: t.channelId,
      now: NOW,
    })
    const ref = { channelId: t.channelId, publicId: made.publicId }
    const queue = () => queueCampaign(t.platform, ref, NOW, t.delivery)
    await expect(queue()).rejects.toThrow("Connect WhatsApp first")
    await t.connect()
    await expect(queue()).rejects.toThrow("for approval first")
    await t.submit(blocks)
    await expect(queue()).rejects.toThrow("not approved")
    for (const template of t.meta.templates) template.status = "APPROVED"
    await expect(queue()).rejects.toThrow("agreed to messages on WhatsApp")
    for (const n of [1, 2, 3]) await t.agree(n)
    // A dead mailbox does not matter here.
    run(t.db, "UPDATE customers SET email_bounced_at = 1, first_name = 'Ada' WHERE id = ?", t.id(1))
    run(t.db, "UPDATE customers SET first_name = NULL WHERE id = ?", t.id(2))
    expect(await previewCampaignRecipients(t.platform, ref, NOW)).toMatchObject({
      count: 3,
      sample: [numberOf(1), numberOf(2), numberOf(3)],
    })

    await queue()
    // Said after it was queued.
    expect(await t.write(3, "Dur")).toBe(true)
    const handlers = createCampaignHandlers(t.delivery)
    const tick = async () => {
      while ((await runOutboxOnce(t.platform, handlers, { now: NOW, limit: 50 })).claimed > 0);
    }
    await tick()
    run(t.db, "UPDATE outbox SET status = 'pending' WHERE event = 'email_campaign.send'")
    await tick()
    const message = (to: string, name: string) => ({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "template",
      template: {
        name: t.meta.templates[0]?.name,
        language: { code: "en" },
        components: [
          { type: "body", parameters: [{ type: "text", text: name }] },
          {
            type: "button",
            sub_type: "url",
            index: "0",
            parameters: [{ type: "text", text: "Spring%20sale" }],
          },
        ],
      },
    })
    expect(t.meta.sent).toEqual([message("905551110001", "Ada"), message("905551110002", "there")])
    expect(t.sent).toEqual([])
    expect(await getCampaign(t.platform, ref)).toMatchObject({ sentCount: 2 })

    // Meta takes a message first and says later that it did not arrive.
    const failed = (id: string, code: number, details: string) =>
      t.report({
        statuses: [{ id, status: "failed", errors: [{ code, error_data: { details } }] }],
      })
    await failed("wamid.1", 131042, "No payment method")
    await failed("wamid.2", 131026, "Not on WhatsApp")
    expect(one(t.db, "SELECT group_concat(status || recipient) FROM whatsapp_sends")).toBe(
      "failed***01,no_account***02",
    )
    expect(await whatsappStatus(t.platform, t.channelId, NOW)).toMatchObject({
      state: "on",
      failure: "No payment method",
    })

    const test = (phone?: string) =>
      sendCampaignTest(t.platform, ref, { email: "me@shop.example", phone }, t.delivery)
    expect(await test("+905559999999")).toEqual({ status: "sent" })
    await expect(test()).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })

  it("believes only what is signed with its own secret", async () => {
    const t = await whatsappSetup(getDb)
    await t.connect()
    await t.agree(1)
    const consent = () => whatsappConsent(t.platform, t.id(1))
    expect(await t.write(1, "STOP", "forged")).toBe(false)
    await t.write(1, "please do not stop")
    await t.report({
      metadata: { phone_number_id: "1" },
      messages: [{ from: "905551110001", text: { body: "STOP" } }],
    })
    expect((await consent())?.granted).toBe(true)
    await t.write(1, "stop")
    expect(await consent()).toMatchObject({ granted: false, source: "reply" })
  })

  it("holds a message of an automation until Meta approved it", async () => {
    const t = await whatsappSetup(getDb, 3)
    await t.connect()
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
    await expect(t.on("welcome", { messages: [message] })).rejects.toThrow("for approval first")
    await t.submit(blocks)
    await t.on("welcome", { messages: [message] })
    t.consent(1, NOW + 1)
    await t.agree(2, NOW + 1)
    await t.at(NOW + HOUR)
    expect(t.meta.sent).toEqual([])
    for (const template of t.meta.templates) template.status = "APPROVED"
    await t.at(NOW + HOUR + 1)
    expect(t.meta.sent).toEqual([])
    expect(await t.at(NOW + 2 * HOUR)).toEqual([])
    await t.at(NOW + 4 * HOUR)
    expect(t.meta.sent.map((one) => one.to)).toEqual(["905551110002"])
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
