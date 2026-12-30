import type { Outside } from "../../../platform"

export const TELEGRAM_URL = "https://api.telegram.org/bot"
export const FAKE_BOT_KEY = "123456789:AAE-test-key-of-the-shop-0123456789"

type Button = { text: string; url?: string; callback_data?: string }
type Sent = {
  chat_id: string
  text: string
  link_preview_options: { url?: string; is_disabled?: boolean }
  reply_markup?: { inline_keyboard: Button[][] }
}
const TAGS = /<\/?(b|i|u|s|code)>|<a href="[^"<>]*">|<\/a>/g

/** Telegram in memory, as far as the shop talks to it. */
export function fakeTelegram() {
  const state = {
    hook: null as { url: string; secret_token: string } | null,
    sent: [] as Sent[],
    /** Chats that blocked the bot. */
    blocked: new Set<string>(),
    /** Groups that go by another number now. */
    moved: new Map<string, number>(),
    /** What was written to the bot while it reports to nobody. */
    waiting: [] as { update_id: number }[],
    /** The buttons under the message that was changed last. */
    buttons: [] as Button[][],
    /** Its text now. */
    edited: "",
    down: false,
  }
  /** `call` is what stands after `/bot` in the address. */
  const answer = (call: string, body: string): [number, unknown] => {
    const refuse = (error_code: number, description: string): [number, unknown] => [
      error_code,
      { ok: false, error_code, description },
    ]
    const ok = (result: unknown): [number, unknown] => [200, { ok: true, result }]
    const [key, method] = call.split("/")
    if (key !== FAKE_BOT_KEY) return refuse(401, "Unauthorized")
    const read = Object.fromEntries(
      [...new URLSearchParams(body)].map(([name, value]) => {
        if (name === "text" || !/^[[{]|^(true|false)$/.test(value)) return [name, value]
        return [name, JSON.parse(value)]
      }),
    )
    if (method === "getMe")
      return ok({ id: 123456789, is_bot: true, first_name: "Atölye", username: "atolye_bot" })
    if (method === "setWebhook") {
      // The real one takes no plain address at all; a trial shop on this computer has no other.
      if (!/^https:|^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(String(read.url)))
        return refuse(400, "Bad Request: bad webhook: An HTTPS URL must be provided for webhook")
      state.hook = read as typeof state.hook
      return ok(true)
    }
    if (method === "deleteWebhook") {
      state.hook = null
      return ok(true)
    }
    if (method === "getWebhookInfo")
      return ok({
        url: state.hook?.url ?? "",
        pending_update_count: state.hook ? state.waiting.length : 0,
        ...(state.hook && state.waiting.length > 0 ? { last_error_message: "Timed out" } : {}),
      })
    if (method === "getUpdates") {
      state.waiting = state.waiting.filter((one) => one.update_id >= Number(read.offset ?? 0))
      return ok(state.waiting)
    }
    if (method === "editMessageText") {
      state.edited = String(read.text)
      state.buttons = (read as Pick<Sent, "reply_markup">).reply_markup?.inline_keyboard ?? []
      return ok(true)
    }
    if (method !== "sendMessage") return refuse(404, "Not Found")
    const message = read as Sent
    if (state.blocked.has(message.chat_id))
      return refuse(403, "Forbidden: bot was blocked by the user")
    const migrate_to_chat_id = state.moved.get(message.chat_id)
    if (migrate_to_chat_id)
      return [
        400,
        {
          ok: false,
          error_code: 400,
          description: "Bad Request: group chat was upgraded to a supergroup chat",
          parameters: { migrate_to_chat_id },
        },
      ]
    if (/[<>]/.test(message.text.replace(TAGS, "")))
      return refuse(400, "Bad Request: can't parse entities")
    state.sent.push(message)
    return ok({ message_id: state.sent.length, date: 1, chat: { id: 1, type: "private" } })
  }
  const outside: Outside = {
    resolve: async () => ["93.184.216.34"],
    fetch: async (url, init) => {
      if (state.down) throw new Error("connect ECONNREFUSED")
      const [status, body] = answer(url.slice(TELEGRAM_URL.length), String(init.body ?? ""))
      return { status, headers: new Headers(), text: JSON.stringify(body), cut: false }
    },
  }
  return { state, answer, outside }
}
