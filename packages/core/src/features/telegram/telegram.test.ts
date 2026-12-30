import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import { telegramSetup } from "./__testing__/setup"
import { disconnectTelegram, telegramStatus } from "./index"

const DAY = 86_400_000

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

    expect(await t.connect()).toMatchObject({ state: "on", username: "atolye_bot", owner: null })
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
    const owner = async () => (await telegramStatus(t.platform, t.channelId, NOW)).owner
    const link = await t.start()
    expect(await t.write(1, link, NOW, "forged")).toBe(false)
    const refused = { text: expect.stringContaining("only tells the owner") }
    expect(await t.write(1, "/start")).toMatchObject(refused)
    expect(await t.write(1, `/start zzzzzz-${"0".repeat(32)}`)).toMatchObject(refused)
    expect(await t.write(1, link, NOW + 2 * DAY)).toMatchObject(refused)
    expect(await owner()).toBeNull()
    expect(await t.write(1, link)).toMatchObject({ method: "sendMessage", chat_id: "1001" })
    expect(await owner()).toBe("Ada 1")
    expect(await t.write(1, "please do not stop")).toBeNull()
    // Somebody else's STOP does not end them.
    await t.write(2, "/stop")
    expect(await owner()).toBe("Ada 1")
    await t.write(1, "DUR")
    expect(await owner()).toBeNull()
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
