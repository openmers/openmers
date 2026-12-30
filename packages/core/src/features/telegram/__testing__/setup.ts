import { ANONYMOUS_ACTOR } from "../../../ctx"
import { automationSetup } from "../../automations/__testing__/setup"
import { NOW, one } from "../../notify/__testing__/notifyHarness"
import { connectTelegram, receiveTelegram, telegramStartUrl } from "../index"
import { FAKE_BOT_KEY, fakeTelegram } from "./fakeTelegram"

export const chatOf = (n: number) => 1000 + n

/** A shop with customers and a Telegram it can be connected to. */
export async function telegramSetup(getDb: Parameters<typeof automationSetup>[0], customers = 2) {
  const t = await automationSetup(getDb, customers)
  const { state, outside } = fakeTelegram()
  // `on` of the setup reads the same object, so its automations reach Telegram too.
  const platform = Object.assign(t.platform, { outside, secrets: { kek: "test-kek" } })
  const ctx = { platform, channelId: t.channelId, now: NOW, actor: ANONYMOUS_ACTOR }
  const id = (n: number) =>
    Number(one(t.db, `SELECT id FROM customers WHERE public_id = 'cus_mail${n}'`))
  const connect = (token = FAKE_BOT_KEY, shopUrl: string | null = "https://shop.example") =>
    connectTelegram(ctx, { token, shopUrl })
  const channel = String(one(t.db, `SELECT public_id FROM channels WHERE id = ${t.channelId}`))
  /** Telegram reports something to the shop. */
  const report = (update: object, now = NOW, secret = state.hook?.secret_token ?? "") =>
    receiveTelegram(
      { platform, now, requestId: "" },
      { channel, secret, raw: JSON.stringify({ update_id: 1, ...update }) },
    )
  const chat = (n: number) => ({ id: chatOf(n), type: "private", first_name: `Ada ${n}` })
  const write = (n: number, text: string, now = NOW, secret?: string) =>
    report({ message: { message_id: 1, date: 1, chat: chat(n), text } }, now, secret)
  /** The customer presses the button of their account and then Start. */
  const start = async (n: number, now = NOW) => {
    const url = await telegramStartUrl(platform, t.channelId, `cus_mail${n}`, now)
    return write(n, `/start ${new URL(String(url)).searchParams.get("start")}`, now)
  }
  return { ...t, ctx, telegram: state, id, chat, connect, report, write, start }
}
