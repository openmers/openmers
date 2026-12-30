import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import { telegramSetup } from "./__testing__/setup"
import {
  disconnectTelegram,
  removeTelegramChat,
  telegramStatus,
  testTelegram,
  updateTelegram,
} from "./index"

const DAY = 86_400_000

describeOnTargets("Telegram", (getDb) => {
  it("connects a bot, says how it is doing and lets go of it", async () => {
    const t = await telegramSetup(getDb)
    const status = () => telegramStatus(t.platform, t.channelId, NOW)
    expect(await status()).toMatchObject({ state: "off" })
    const wrong = { code: "INVALID_INPUT" }
    await expect(t.connect("nonsense")).rejects.toMatchObject(wrong)
    await expect(t.connect(`1${"2".repeat(8)}:${"x".repeat(35)}`)).rejects.toThrow("know this bot")
    expect(await status()).toMatchObject({ state: "off" })

    expect(await t.connect()).toMatchObject({ state: "on", username: "atolye_bot", chats: [] })
    await expect(t.connect()).rejects.toMatchObject({ code: "INVALID_STATE" })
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
    expect(await t.connect()).toMatchObject({ state: "on" })
  })

  it("believes only Telegram and only a link of its own", async () => {
    const t = await telegramSetup(getDb)
    await t.connect()
    const link = await t.start()
    expect(await t.write(1, link, NOW, "forged")).toBe(false)
    const refused = { text: expect.stringContaining("team of the shop") }
    expect(await t.write(1, "/start")).toMatchObject(refused)
    expect(await t.write(1, `/start zzzzzz-${"0".repeat(32)}`)).toMatchObject(refused)
    expect(await t.write(1, link, NOW + 2 * DAY)).toMatchObject(refused)
    expect(await t.chats()).toEqual([])
    expect(await t.write(1, link)).toMatchObject({ method: "sendMessage", chat_id: "1001" })
    expect(await t.chats()).toEqual(["Ada 1"])
    expect(await t.write(1, "please do not stop")).toBeNull()
    // Somebody else's STOP does not end them.
    await t.write(2, "/stop")
    expect(await t.chats()).toEqual(["Ada 1"])
    await t.write(1, "DUR")
    expect(await t.chats()).toEqual([])
  })

  it.each([null, "http://shop.example"])(
    "sets up a shop Telegram cannot reach: %s",
    async (address) => {
      const t = await telegramSetup(getDb)
      expect(await t.connect(undefined, address)).toMatchObject({ state: "on" })
      expect(t.telegram.hook).toBeNull()
      const text = await t.start()
      t.telegram.waiting = [{ update_id: 7, message: { chat: t.chat(1), text } } as never]
      expect(await t.chats()).toEqual(["Ada 1"])
      expect(t.telegram.waiting).toEqual([])
      expect(t.telegram.sent).toMatchObject([{ chat_id: "1001" }])
      expect(await t.chats()).toEqual(["Ada 1"])
      expect(t.telegram.sent).toHaveLength(1)
      const input = { orderButtons: true, shopUrl: address }
      await expect(updateTelegram(t.ctx, input)).rejects.toThrow("Buttons need")
      const online = { orderButtons: true, shopUrl: "https://shop.example" }
      expect(await updateTelegram(t.ctx, online)).toMatchObject({ orderButtons: true })
      expect(t.telegram.hook).not.toBeNull()
      // Something on the way, a firewall for example, keeps the reports out.
      t.telegram.waiting = [{ update_id: 8 }]
      const { failure } = await telegramStatus(t.platform, t.channelId, NOW)
      expect(failure).toBe("Telegram cannot reach the shop: Timed out")
    },
  )

  it("writes to groups too, each link only for its kind of chat", async () => {
    const t = await telegramSetup(getDb)
    await t.connect()
    const group = { id: -5, type: "group", title: "Team" }
    await t.report({ message: { chat: group, text: await t.start() } })
    expect(await t.chats()).toEqual([])
    await t.startGroup(-5, "Team")
    await t.write(1, await t.start())
    expect(await t.chats()).toEqual(["Team", "Ada 1"])
    // Talk in the group, and commands for other bots, change nothing.
    for (const text of ["stop", "/stop@other_bot"])
      await t.report({ message: { chat: group, text } })
    expect(await t.chats()).toHaveLength(2)
    t.telegram.moved.set("-5", -1005)
    await testTelegram(t.ctx, { template: "{{order_number}}\n{{shop}}" })
    expect(t.telegram.sent.map((one) => one.chat_id)).toEqual(["-1005", "1001"])
    const team = { ...group, id: -1005, type: "supergroup" }
    await t.report({ message: { chat: team, text: "/stop@atolye_bot" } })
    expect(await t.chats()).toEqual(["Ada 1"])
    const { chats } = await telegramStatus(t.platform, t.channelId, NOW)
    await removeTelegramChat(t.ctx, Number(chats[0]?.id))
    expect(await t.chats()).toEqual([])
    await expect(testTelegram(t.ctx, {})).rejects.toThrow("Choose first")
  })

  it("tries again after a failure and shows why it failed", async () => {
    const t = await telegramSetup(getDb)
    await t.connect()
    run(
      t.db,
      `INSERT INTO telegram_sends (channel_id, outbox_public_id, status, error, created_at)
       VALUES (?, 'obx_1', 'failed', 'Telegram answered: no', ?)`,
      t.channelId,
      NOW - 1,
    )
    const at = async (now: number) => (await telegramStatus(t.platform, t.channelId, now)).failure
    expect(await at(NOW)).toContain("answered: no")
    expect(await at(NOW + DAY)).toBeNull()
  })
})
