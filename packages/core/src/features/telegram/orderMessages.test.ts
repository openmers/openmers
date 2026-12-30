import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { runOutboxOnce } from "../../jobs"
import { anonymizeCustomer, exportCustomerData } from "../customers"
import { createNotifyHandlers } from "../notify"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import { orderHistory } from "../orders"
import { enqueueStatement } from "../outbox"
import { chatOf, telegramSetup } from "./__testing__/setup"
import { createTelegramHandlers, orderTelegram, telegramOrderChat } from "./index"

const HOUR = 3_600_000

async function orderSetup(getDb: Parameters<typeof telegramSetup>[0]) {
  const t = await telegramSetup(getDb, 3)
  await t.connect()
  const { platform, channelId, db } = t
  let count = 0
  /** An order of a customer; the box at the checkout may be ticked. */
  const order = (n: number, ticked = true) => {
    count += 1
    t.order(n, NOW)
    if (ticked)
      run(
        db,
        `UPDATE checkout_reservations SET snapshot = '{"consents":{"order_telegram":1}}'
         WHERE public_id = ?`,
        `rsv_auto${count}`,
      )
    return `ord_auto${count}`
  }
  const page = (id: string, signedIn = false) =>
    orderTelegram(platform, { channelId, orderPublicId: id, signedIn, now: NOW })
  /** The buyer opens the bot from the page of the order. */
  const press = async (n: number, id: string, signedIn = false) => {
    const url = String((await page(id, signedIn))?.url)
    return t.write(n, `/start ${new URL(url).searchParams.get("start")}`)
  }
  const handlers = {
    ...createNotifyHandlers({ urls: t.delivery.urls, orderChat: telegramOrderChat }),
    ...createTelegramHandlers(t.delivery),
  }
  const work = async (now = NOW) => {
    const before = t.telegram.sent.length
    while ((await runOutboxOnce(platform, handlers, { now, limit: 200 })).claimed > 0);
    return t.telegram.sent.slice(before)
  }
  const event = (name: string, id: string) =>
    platform.atomic([
      enqueueStatement(platform.db, { kind: "event", event: name, payload: { order: id } }, NOW),
    ])
  return { ...t, order, page, press, work, event }
}

describeOnTargets("order messages on Telegram", (getDb) => {
  it("writes about an order once its buyer pressed Start, and stops at STOP", async () => {
    const t = await orderSetup(getDb)
    const plain = t.order(1, false)
    expect(await t.page(plain)).toBeNull()
    const id = t.order(1)
    expect(await t.page(id)).toMatchObject({ on: false })
    await t.event("order.placed", id)
    expect(await t.work()).toEqual([])

    expect(await t.press(1, id)).toMatchObject({ text: expect.stringContaining("A-2") })
    await t.press(1, id)
    const [first, ...more] = await t.work()
    expect(more).toEqual([])
    expect(first).toMatchObject({ chat_id: String(chatOf(1)) })
    expect(first?.text).toMatch(/^<b>.*A-2/)
    expect(first?.text).toContain("Thanks for your order A-2")
    expect(first?.reply_markup?.inline_keyboard[0]?.[0]?.url).toContain("/order?token=otk_")
    expect(await t.page(id)).toMatchObject({ on: true })

    await t.event("order.cancelled", id)
    expect(await t.work()).toHaveLength(1)
    const said = (await orderHistory(t.platform, id)).flatMap((item) => item.message ?? [])
    expect(said.filter((item) => item.channel === "telegram").map((item) => item.type)).toEqual(
      expect.arrayContaining(["order_placed", "order_cancelled"]),
    )
    await t.write(1, "/stop")
    await t.event("order.cancelled", id)
    expect(await t.work(NOW + HOUR)).toEqual([])
    expect(await t.page(id)).toMatchObject({ on: false })
  })

  it("knows the chat of a customer who was signed in, never that of a guest", async () => {
    const t = await orderSetup(getDb)
    const guest = t.order(1)
    // Anybody may type this address at the checkout, so their chat stays with their order.
    await t.press(2, guest)
    expect(await t.page(t.order(1))).toMatchObject({ on: false })
    await t.press(1, t.order(1), true)
    await t.work()
    const next = t.order(1)
    expect(await t.page(next)).toMatchObject({ on: true })
    expect(await t.page(t.order(1, false))).toBeNull()
    await t.event("order.placed", next)
    expect((await t.work()).map((one) => one.chat_id)).toEqual([String(chatOf(1))])
    // Whoever gets the news there gets the order too.
    await t.start(3)
    expect(await t.page(t.order(3))).toMatchObject({ on: true })
  })

  it("follows the switch of the mail and forgets the chat of an erased customer", async () => {
    const t = await orderSetup(getDb)
    const { channelId, platform } = t
    const id = t.order(1)
    await t.press(1, id)
    run(
      t.db,
      `INSERT INTO notification_settings (sales_channel_id, type, channel, enabled, created_at, updated_at)
       VALUES (?, 'order_placed', 'email', 0, 1, 1)`,
      channelId,
    )
    expect(await t.work()).toEqual([])
    const copy = await exportCustomerData(platform, { customerId: t.id(1), channelId, now: NOW })
    expect(copy?.telegramOrderChats).toMatchObject([{ order: "A-1", chatId: String(chatOf(1)) }])
    run(t.db, "INSERT OR IGNORE INTO customer_channels SELECT id, ?, 1 FROM customers", channelId)
    run(t.db, "UPDATE orders SET state = 'completed', fulfillment_status = 'delivered'")
    await anonymizeCustomer(platform, { customerPublicId: "cus_mail1", channelId, now: NOW })
    expect(one(t.db, "SELECT count(*) FROM telegram_order_chats")).toBe(0)
  })
})
