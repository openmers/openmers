import { describeOnTargets } from "@openmers/test-utils"
import { expect, it, vi } from "vitest"
import { runOutboxOnce } from "../../jobs"
import { createNotifyHandlers } from "../notify"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import { enqueueStatement } from "../outbox"
import { chatOf, telegramSetup } from "./__testing__/setup"
import { createTelegramHandlers, telegramNewOrder, updateTelegram } from "./index"
import { fillTemplate } from "./template"

async function ownerSetup(getDb: Parameters<typeof telegramSetup>[0]) {
  const t = await telegramSetup(getDb)
  const { platform } = t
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
  const join = async () => t.write(9, await t.start())
  return { ...t, buy, join }
}

describeOnTargets("new orders on the owner's Telegram", (getDb) => {
  it("writes each order once to the owner, never to the buyer", async () => {
    const t = await ownerSetup(getDb)
    expect(await t.buy()).toEqual([])
    await t.connect()
    expect(await t.buy()).toEqual([])
    await t.join()
    t.telegram.down = true
    expect(await t.buy()).toEqual([])
    t.telegram.down = false
    const [message, ...more] = await t.buy(2)
    expect(more).toEqual([])
    expect(message).toMatchObject({ chat_id: String(chatOf(9)) })
    expect(message?.text).toMatch(/^<b>.*A-4<\/b>/)
    expect(message?.text).toContain("Moda &lt;1&gt;")
    expect(message?.text).toContain("+905320000000")
    expect(message?.reply_markup?.inline_keyboard[0]?.[0]?.url).toBe(
      "https://shop.example/admin/orders/ord_auto4",
    )
  })

  it("stops when the owner writes STOP or blocks the bot", async () => {
    const t = await ownerSetup(getDb)
    await t.connect()
    await t.join()
    await t.write(9, "/stop")
    expect(await t.buy()).toEqual([])
    expect(await t.chats()).toEqual([])
    await t.join()
    expect(await t.buy()).toHaveLength(1)
    await t.report({ my_chat_member: { chat: t.chat(9), new_chat_member: { status: "kicked" } } })
    expect(await t.buy()).toEqual([])
  })

  it("writes the owner's own text to everybody once, without lines that have nothing to say", async () => {
    const t = await ownerSetup(getDb)
    await t.connect()
    await t.join()
    await t.startGroup(-5, "Team")
    const template = "<p><strong>&lt;{{order_number}}&gt;</strong></p>\nNote: {{note}}\n{{unknown}}"
    await updateTelegram(t.ctx, { template, shopUrl: null })
    const sent = await t.buy(2)
    expect(sent.map((message) => message.chat_id).sort()).toEqual(["-5", String(chatOf(9))])
    expect(sent[0]?.text).toBe("<b>&lt;A-1&gt;</b>\n{{unknown}}")
    expect(await updateTelegram(t.ctx, { template: " ", shopUrl: null })).toMatchObject({
      template: expect.stringContaining("{{products}}"),
    })
  })

  it("changes an order from its message, only in a chosen chat and while the owner allows it", async () => {
    const t = await ownerSetup(getDb)
    await t.connect()
    await t.join()
    await updateTelegram(t.ctx, { orderButtons: true, shopUrl: "https://shop.example" })
    const [message] = await t.buy()
    const keyboard = message?.reply_markup?.inline_keyboard ?? []
    const orders = { requestId: "req_1", methods: vi.fn(async () => () => undefined) }
    const press = (step: string, n = 9) =>
      t.report(
        {
          callback_query: {
            id: "q1",
            data: `o:${step}:ord_auto1`,
            from: { first_name: "Ada" },
            message: {
              message_id: 1,
              chat: t.chat(n),
              reply_markup: { inline_keyboard: keyboard },
            },
          },
        },
        NOW,
        undefined,
        orders,
      )
    const state = () => one(t.db, "SELECT state FROM orders WHERE public_id = 'ord_auto1'")
    const steps = () => t.telegram.buttons.flat().map((button) => button.callback_data)
    expect(keyboard.flat().map((button) => button.callback_data)).toEqual([
      undefined,
      "o:menu:ord_auto1",
    ])
    expect(await press("cancel", 2)).toMatchObject({ show_alert: true })
    expect(message?.text).toContain("Status: Processing")
    await press("menu")
    expect(t.telegram.edited).toBe(message?.text)
    expect(steps()).toEqual([undefined, "o:ship:ord_auto1", "o:ask:ord_auto1", "o:close:ord_auto1"])
    await press("ask")
    expect(steps()).toEqual([undefined, "o:cancel:ord_auto1", "o:close:ord_auto1"])
    expect(state()).toBe("placed")
    await updateTelegram(t.ctx, { orderButtons: false, shopUrl: null })
    expect(await press("cancel")).toMatchObject({ show_alert: true })
    expect(state()).toBe("placed")
    await updateTelegram(t.ctx, { orderButtons: true, shopUrl: "https://shop.example" })
    expect(await press("cancel")).toEqual({
      method: "answerCallbackQuery",
      callback_query_id: "q1",
    })
    expect(state()).toBe("cancelled")
    expect(t.telegram.edited).toContain("Status: Cancelled")
    expect(t.telegram.sent.at(-1)?.text).toContain("cancelled (Ada)")
    expect(one(t.db, "SELECT after FROM audit_log WHERE action = 'telegram:order'")).toContain(
      "Ada",
    )
    expect(await press("menu")).toMatchObject({ show_alert: true })
  })
})

it("cuts a long order without breaking its last sign", () => {
  const empty = {
    order_number: "1",
    total: "",
    payment: "",
    shipping: "",
    status: "",
    customer: "",
  }
  const rest = { email: "", phone: "", address: "", note: "", shop: "" }
  const values = { ...empty, ...rest, products: "<".repeat(5000) }
  expect(fillTemplate("{{order_number}}\n{{products}}", values)).toMatch(/(&lt;){3000,}…$/)
  expect(fillTemplate("{{note}}", values)).toBe("1")
})
