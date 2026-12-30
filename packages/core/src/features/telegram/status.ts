import { telegramSends } from "@openmers/db"
import { and, desc, eq, gt } from "drizzle-orm"
import { localeOf } from "../../lib/locale"
import { shopScene } from "../messages"
import { hookPath, type TelegramBot, telegramBot, telegramChatsOf, telegramRow } from "./bot"
import { telegram } from "./client"
import { hearTelegram } from "./incoming"
import { joinLinks } from "./links"
import { defaultTemplate } from "./template"
import { TelegramError, type TelegramPlatform } from "./types"

const DAY_MS = 86_400_000

export type TelegramStatus = {
  /** error: Telegram does not take the key any more, or cannot be reached. */
  state: "off" | "on" | "error"
  username: string | null
  name: string | null
  /** The people and groups that get the new orders. */
  chats: { id: number; name: string; kind: "person" | "group" }[]
  /** Makes whoever opens it get the new orders. */
  joinUrl: string | null
  /** Asks for a group, puts the bot into it and sends the new orders there. */
  groupUrl: string | null
  template: string
  defaultTemplate: string
  /** Whether the message has buttons that change the order. */
  orderButtons: boolean
  problem: string | null
  /** Why the last message that did not arrive today failed. */
  failure: string | null
}

/** Asks Telegram whether the bot still works for us. */
export async function telegramStatus(
  p: TelegramPlatform,
  channelId: number,
  now: number,
): Promise<TelegramStatus> {
  const row = await telegramRow(p, channelId)
  const { lang } = await shopScene(p, channelId, null)
  const standard = defaultTemplate(localeOf(lang))
  const base: TelegramStatus = {
    state: "off",
    username: row?.username ?? null,
    name: row?.name ?? null,
    chats: [],
    joinUrl: null,
    groupUrl: null,
    template: row?.template ?? standard,
    defaultTemplate: standard,
    orderButtons: row?.orderButtons ?? false,
    problem: null,
    failure: null,
  }
  if (!row) return base
  let error: Error | null = null
  let unheard: string | null = null
  try {
    const bot = await telegramBot(p, channelId)
    Object.assign(base, await joinLinks(bot, now))
    const hook = await telegram(p, bot.token, (api) => api.getWebhookInfo())
    if (!hook.url) await askForReports(p, bot, now)
    else if (!hook.url.endsWith(await hookPath(p, channelId)))
      throw new TelegramError("INVALID_STATE", "another program took this bot over")
    else if (hook.pending_update_count > 0 && hook.last_error_message)
      unheard = `Telegram cannot reach the shop: ${hook.last_error_message.slice(0, 200)}`
  } catch (caught) {
    error = caught as Error
  }
  const [failed] = await p.db
    .select({ error: telegramSends.error })
    .from(telegramSends)
    .where(
      and(
        eq(telegramSends.channelId, channelId),
        eq(telegramSends.status, "failed"),
        gt(telegramSends.createdAt, now - DAY_MS),
      ),
    )
    .orderBy(desc(telegramSends.createdAt), desc(telegramSends.id))
    .limit(1)
  return {
    ...base,
    state: error ? "error" : "on",
    joinUrl: error ? null : base.joinUrl,
    groupUrl: error ? null : base.groupUrl,
    chats: (await telegramChatsOf(p, channelId)).map(({ id, name, kind }) => ({ id, name, kind })),
    problem: error?.message ?? null,
    failure: unheard ?? failed?.error ?? null,
  }
}

/** Telegram cannot reach this shop, so we fetch what was written while the page is looked at. */
async function askForReports(p: TelegramPlatform, bot: TelegramBot, now: number) {
  try {
    const allowed_updates = ["message", "my_chat_member"] as const
    const updates = await telegram(p, bot.token, (api) =>
      api.getUpdates({ timeout: 0, allowed_updates: [...allowed_updates] }),
    )
    const last = updates.at(-1)
    if (!last) return
    // Asking for what comes after them is how Telegram learns that these were heard.
    await telegram(p, bot.token, (api) =>
      api.getUpdates({ offset: last.update_id + 1, limit: 1, timeout: 0 }),
    )
    for (const update of updates) {
      const reply = await hearTelegram({ platform: p, now }, bot, update)
      if (reply?.method !== "sendMessage") continue
      const { method, ...message } = reply
      await telegram(p, bot.token, (api) => api.sendMessage(message))
    }
  } catch (error) {
    // Two open pages ask at once; the next look hears the rest.
    console.warn(`[telegram] reports: ${(error as Error).message}`)
  }
}
