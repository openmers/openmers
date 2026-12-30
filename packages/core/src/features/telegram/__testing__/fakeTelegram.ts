import type { Outside } from "../../../platform"

export const TELEGRAM_URL = "https://api.telegram.org/bot"
export const FAKE_BOT_KEY = "123456789:AAE-test-key-of-the-shop-0123456789"

type Sent = {
  chat_id: string
  text: string
  link_preview_options: { url?: string; is_disabled?: boolean }
  reply_markup?: { inline_keyboard: { text: string; url: string }[][] }
}
const TAGS = /<\/?(b|i|u|s|code)>|<a href="[^"<>]*">|<\/a>/g

/** Telegram in memory, as far as the shop talks to it. */
export function fakeTelegram() {
  const state = {
    hook: null as { url: string; secret_token: string } | null,
    sent: [] as Sent[],
    /** Chats that blocked the bot. */
    blocked: new Set<string>(),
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
        if (!/^[[{]|^(true|false)$/.test(value)) return [name, value]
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
    if (method === "getWebhookInfo") return ok({ url: state.hook?.url ?? "" })
    if (method !== "sendMessage") return refuse(404, "Not Found")
    const message = read as Sent
    if (state.blocked.has(message.chat_id))
      return refuse(403, "Forbidden: bot was blocked by the user")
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
