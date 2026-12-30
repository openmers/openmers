import { ANONYMOUS_ACTOR } from "../../../ctx"
import { automationSetup } from "../../automations/__testing__/setup"
import { NOW, one } from "../../notify/__testing__/notifyHarness"
import { connectTelegram, receiveTelegram, type TelegramOrders, telegramStatus } from "../index"
import { FAKE_BOT_KEY, fakeTelegram } from "./fakeTelegram"

export const chatOf = (n: number) => 1000 + n

/** A shop with customers and a Telegram it can be connected to. */
export async function telegramSetup(getDb: Parameters<typeof automationSetup>[0], customers = 2) {
  const t = await automationSetup(getDb, customers)
  const { state, outside } = fakeTelegram()
  const platform = Object.assign(t.platform, { outside, secrets: { kek: "test-kek" } })
  const ctx = { platform, channelId: t.channelId, now: NOW, actor: ANONYMOUS_ACTOR }
  const connect = (token = FAKE_BOT_KEY, shopUrl: string | null = "https://shop.example") =>
    connectTelegram(ctx, { token, shopUrl })
  const channel = String(one(t.db, `SELECT public_id FROM channels WHERE id = ${t.channelId}`))
  /** Telegram reports something to the shop. */
  const report = (
    update: object,
    now = NOW,
    secret = state.hook?.secret_token ?? "",
    orders?: TelegramOrders,
  ) =>
    receiveTelegram(
      { platform, now, orders },
      { channel, secret, raw: JSON.stringify({ update_id: 1, ...update }) },
    )
  const chat = (n: number) => ({ id: chatOf(n), type: "private", first_name: `Ada ${n}` })
  const write = (n: number, text: string, now = NOW, secret?: string) =>
    report({ message: { message_id: 1, date: 1, chat: chat(n), text } }, now, secret)
  /** What Telegram hands over when somebody opens the link of the settings and presses Start. */
  const start = async (now = NOW) => {
    const { joinUrl } = await telegramStatus(platform, t.channelId, now)
    return `/start ${new URL(String(joinUrl)).searchParams.get("start")}`
  }
  /** The same for a group, where Telegram adds the name of the bot. */
  const startGroup = async (id: number, title: string) => {
    const { groupUrl } = await telegramStatus(platform, t.channelId, NOW)
    const code = new URL(String(groupUrl)).searchParams.get("startgroup")
    const group = { id, type: "group", title }
    return report({ message: { chat: group, text: `/start@atolye_bot ${code}` } })
  }
  const chats = async (now = NOW) =>
    (await telegramStatus(platform, t.channelId, now)).chats.map(({ name }) => name)
  return { ...t, ctx, telegram: state, chat, chats, connect, report, write, start, startGroup }
}
