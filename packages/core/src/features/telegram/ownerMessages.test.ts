import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { runOutboxOnce } from "../../jobs"
import { createNotifyHandlers } from "../notify"
import { NOW, run } from "../notify/__testing__/notifyHarness"
import { enqueueStatement } from "../outbox"
import { chatOf, telegramSetup } from "./__testing__/setup"
import { createTelegramHandlers, telegramNewOrder, telegramStatus } from "./index"

async function ownerSetup(getDb: Parameters<typeof telegramSetup>[0]) {
  const t = await telegramSetup(getDb)
  const { platform, channelId } = t
  const urls = { publicUrl: "https://shop.example" }
  const handlers = {
    ...createNotifyHandlers({ urls, onNewOrder: telegramNewOrder }),
    ...createTelegramHandlers({ urls }),
  }
  let count = 0
  /** A customer orders; answers what went out on Telegram. */
  const buy = async (times = 1) => {
    count += 1
    t.order(1, NOW)
    const order = `ord_auto${count}`
    run(
      t.db,
      `UPDATE orders SET shipping_address = '{"firstName":"Ada","lastName":"L","addressLine1":"Moda <1>","city":"Istanbul","country":"TR","phone":"+905320000000"}'
       WHERE public_id = ?`,
      order,
    )
    const before = t.telegram.sent.length
    for (let i = 0; i < times; i++)
      await platform.atomic([
        enqueueStatement(
          platform.db,
          { kind: "event", event: "order.placed", payload: { order } },
          NOW,
        ),
      ])
    while ((await runOutboxOnce(platform, handlers, { now: NOW, limit: 200 })).claimed > 0);
    return t.telegram.sent.slice(before)
  }
  /** The owner opens the bot from the settings. */
  const join = async () => {
    const { testUrl } = await telegramStatus(platform, channelId, NOW)
    return t.write(9, `/start ${new URL(String(testUrl)).searchParams.get("start")}`)
  }
  return { ...t, buy, join }
}

describeOnTargets("new orders on the owner's Telegram", (getDb) => {
  it("writes each order once to the owner, never to the buyer", async () => {
    const t = await ownerSetup(getDb)
    expect(await t.buy()).toEqual([])
    await t.connect()
    await t.start(1)
    expect(await t.buy()).toEqual([])
    await t.join()
    const [message, ...more] = await t.buy(2)
    expect(more).toEqual([])
    expect(message).toMatchObject({ chat_id: String(chatOf(9)) })
    expect(message?.text).toMatch(/^<b>.*A-3<\/b>/)
    expect(message?.text).toContain("Moda &lt;1&gt;")
    expect(message?.text).toContain("+905320000000")
    expect(message?.reply_markup?.inline_keyboard[0]?.[0]?.url).toBe(
      "https://shop.example/admin/orders/ord_auto3",
    )
  })

  it("stops when the owner writes STOP or blocks the bot", async () => {
    const t = await ownerSetup(getDb)
    await t.connect()
    await t.join()
    await t.write(9, "/stop")
    expect(await t.buy()).toEqual([])
    expect(await telegramStatus(t.platform, t.channelId, NOW)).toMatchObject({ tester: null })
    await t.join()
    expect(await t.buy()).toHaveLength(1)
    await t.report({ my_chat_member: { chat: t.chat(9), new_chat_member: { status: "kicked" } } })
    expect(await t.buy()).toEqual([])
  })
})
