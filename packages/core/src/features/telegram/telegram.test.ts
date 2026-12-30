import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { runOutboxOnce } from "../../jobs"
import {
  anonymizeCustomer,
  exportCustomerData,
  mergeCustomers,
  stopTelegram,
  telegramConsent,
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
import { chatOf, telegramSetup } from "./__testing__/setup"
import { disconnectTelegram, previewTelegram, telegramStatus } from "./index"

const HOUR = 3_600_000
const blocks = [
  {
    type: "text" as const,
    html: '<h2>Spring &amp; <em>sun</em></h2><p>Hi {{first_name}}, <a href="/c/new">see</a> &lt;this&gt;</p><ul><li>One</li><li>Two</li></ul>',
  },
  { type: "image" as const, src: "/m/spring.webp", alt: "", url: "" },
  { type: "button" as const, label: "Shop", url: "/c/spring" },
]

describeOnTargets("Telegram", (getDb) => {
  it("connects a bot, says how it is doing and lets go of it", async () => {
    const t = await telegramSetup(getDb)
    const status = () => telegramStatus(t.platform, t.channelId, NOW)
    expect(await status()).toMatchObject({ state: "off" })
    const wrong = { code: "INVALID_INPUT" }
    await expect(t.connect("nonsense")).rejects.toMatchObject(wrong)
    await expect(t.connect(`1${"2".repeat(8)}:${"x".repeat(35)}`)).rejects.toThrow("know this bot")
    await expect(t.connect(undefined, null)).rejects.toThrow("no web address")
    await expect(t.connect(undefined, "http://shop.example")).rejects.toThrow("HTTPS")
    expect(await status()).toMatchObject({ state: "off" })

    expect(await t.connect()).toMatchObject({ state: "on", username: "atolye_bot", subscribers: 0 })
    await expect(t.connect()).rejects.toMatchObject({ code: "INVALID_STATE" })
    await t.start(1)
    expect(await status()).toMatchObject({ subscribers: 1 })
    t.telegram.down = true
    expect(await status()).toMatchObject({
      state: "error",
      problem: "Telegram could not be reached",
    })
    t.telegram.down = false
    if (t.telegram.hook) t.telegram.hook.url = "https://other.example/bot"
    expect(await status()).toMatchObject({ state: "error" })

    await disconnectTelegram(t.ctx)
    expect(t.telegram.hook).toBeNull()
    expect(await status()).toMatchObject({ state: "off" })
    expect(one(t.db, "SELECT count(*) FROM secrets WHERE key LIKE 'telegram.%'")).toBe(0)
    // The same bot comes back to the customers it had.
    expect(await t.connect()).toMatchObject({ subscribers: 1 })
  })

  it("believes only Telegram and only a link of its own", async () => {
    const t = await telegramSetup(getDb)
    await t.connect()
    const consent = () => telegramConsent(t.platform, t.channelId, t.id(1))
    expect(await t.write(1, "STOP", NOW, "forged")).toBe(false)
    expect(await t.write(1, "/start")).toMatchObject({ text: expect.stringContaining("sign in") })
    await t.write(1, `/start cus_mail1-zzzzzz-${"0".repeat(32)}`)
    expect(await consent()).toBeNull()
    expect(await t.start(1)).toMatchObject({
      method: "sendMessage",
      chat_id: String(chatOf(1)),
      text: expect.stringContaining("Welcome"),
    })
    // A shop without a name is called what its bot is called.
    run(t.db, "UPDATE channels SET statement_name = NULL")
    expect(await t.start(1)).toMatchObject({ text: expect.stringContaining("Atölye") })
    expect(await consent()).toMatchObject({ granted: true, source: "account" })
    expect(one(t.db, "SELECT count(*) FROM telegram_consents")).toBe(1)
    expect(await t.write(1, "please do not stop")).toBeNull()
    expect((await consent())?.granted).toBe(true)
    await t.write(1, "/stop")
    expect(await consent()).toMatchObject({ granted: false, source: "reply" })
    await t.start(1, NOW + 1)
    await t.report({ my_chat_member: { chat: t.chat(1), new_chat_member: { status: "kicked" } } })
    expect((await consent())?.granted).toBe(false)
    await t.start(1, NOW + 2)
    const ctx = { platform: t.platform, now: NOW + 3, requestId: "" }
    expect(await stopTelegram(ctx, t.channelId, t.id(1))).toBe(true)
    expect(await consent()).toMatchObject({ granted: false, source: "account" })
  })

  it("sends a campaign once to those who started the bot, and drops who blocked it", async () => {
    const t = await telegramSetup(getDb, 4)
    const made = await createCampaign(t.platform, {
      name: "Spring sale",
      channel: "telegram",
      blocks,
      channelId: t.channelId,
      now: NOW,
    })
    const ref = { channelId: t.channelId, publicId: made.publicId }
    const queue = () => queueCampaign(t.platform, ref, NOW, t.delivery)
    await expect(queue()).rejects.toThrow("Connect Telegram first")
    await t.connect()
    await expect(queue()).rejects.toThrow("gets messages on Telegram yet")
    for (const n of [1, 2, 3]) await t.start(n)
    // A dead mailbox does not matter here.
    run(t.db, "UPDATE customers SET email_bounced_at = 1, first_name = 'A<b' WHERE id = ?", t.id(1))
    expect(await previewCampaignRecipients(t.platform, ref, NOW)).toMatchObject({ count: 3 })
    expect((await queue()).queued).toBe(3)
    t.telegram.blocked.add(String(chatOf(2)))
    const work = async (now: number) => {
      const handlers = createCampaignHandlers(t.delivery)
      while ((await runOutboxOnce(t.platform, handlers, { now, limit: 200 })).claimed > 0);
    }
    t.telegram.down = true
    await work(NOW + 1)
    t.telegram.down = false
    for (let hour = 1; hour < 5; hour += 1) await work(NOW + hour * HOUR)
    expect(t.telegram.sent.map((one) => one.chat_id).sort()).toEqual(["1001", "1003"])
    expect(await getCampaign(t.platform, ref)).toMatchObject({ sentCount: 2, skippedCount: 1 })
    expect((await telegramConsent(t.platform, t.channelId, t.id(2)))?.granted).toBe(false)

    const [first] = t.telegram.sent.filter((one) => one.chat_id === "1001")
    const text = first?.text ?? ""
    expect(text).toContain("<b>Spring &amp; <i>sun</i></b>\n\nHi A&lt;b, <a href=")
    expect(text).toContain("utm_source=telegram&amp;utm_campaign=Spring")
    expect(text).toContain("&lt;this&gt;\n\n• One\n• Two\n\n<i>Write /stop")
    expect(first?.link_preview_options.url).toMatch(/^https:.*spring\.webp$/)
    expect(first?.reply_markup?.inline_keyboard[0]?.[0]).toMatchObject({ text: "Shop" })
  })

  it("shows what does not fit and sends the test to the chosen Telegram", async () => {
    const t = await telegramSetup(getDb)
    const look = (parts: Parameters<typeof previewTelegram>[2]) =>
      previewTelegram(t.platform, t.channelId, parts, t.delivery.urls)
    expect(await look(blocks)).toMatchObject({
      text: expect.stringContaining("*Spring & sun*"),
      buttons: ["Shop"],
      problem: null,
      approval: null,
    })
    expect((await look([])).problem).toContain("needs a text")
    const long = { type: "text" as const, html: `<p>${"a".repeat(4100)}</p>` }
    expect((await look([long])).problem).toContain("too long")
    const mail = { type: "button" as const, label: "Mail", url: "mailto:a@b.c" }
    expect((await look([...blocks, mail])).problem).toContain("web page")

    await t.connect()
    const made = await createCampaign(t.platform, {
      name: "Try",
      channel: "telegram",
      blocks,
      channelId: t.channelId,
      now: NOW,
    })
    const ref = { channelId: t.channelId, publicId: made.publicId }
    const test = () => sendCampaignTest(t.platform, ref, { email: "a@b.c" }, t.delivery)
    await expect(test()).rejects.toThrow("choose who gets the tests")
    const { testUrl } = await telegramStatus(t.platform, t.channelId, NOW)
    await t.write(9, `/start ${new URL(String(testUrl)).searchParams.get("start")}`)
    expect(await telegramStatus(t.platform, t.channelId, NOW)).toMatchObject({ tester: "Ada 9" })
    expect(await test()).toEqual({ status: "sent" })
    expect(t.telegram.sent.map((one) => one.chat_id)).toEqual(["1009"])
  })

  it("runs an automation, and keeps the chat only as long as the customer", async () => {
    const t = await telegramSetup(getDb, 3)
    await t.connect()
    const message = {
      channel: "telegram" as const,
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
    await t.start(2, NOW + 1)
    await t.at(NOW + HOUR)
    await t.at(NOW + 2 * HOUR)
    expect(t.telegram.sent.map((one) => one.chat_id)).toEqual(["1002"])
    expect(one(t.db, "SELECT count(*) FROM automation_sends")).toBe(1)

    const { channelId, platform } = t
    run(t.db, "INSERT OR IGNORE INTO customer_channels SELECT id, ?, 1 FROM customers", channelId)
    await mergeCustomers(platform, {
      keepPublicId: "cus_mail3",
      mergePublicId: "cus_mail2",
      channelId,
      now: NOW,
    })
    const copy = await exportCustomerData(platform, { customerId: t.id(3), channelId, now: NOW })
    expect(copy?.telegramConsents).toMatchObject([{ chatId: "1002", granted: true }])
    await anonymizeCustomer(platform, { customerPublicId: "cus_mail3", channelId, now: NOW })
    expect(one(t.db, "SELECT group_concat(granted || chat_id) FROM telegram_consents")).toBe("0")
  })
})
