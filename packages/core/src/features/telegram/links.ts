import { hmacHex } from "../apps"
import { constantTimeEqual } from "../secrets"

/**
 * One to two hours: enough to find the phone, short enough that a copied address is soon worth
 * nothing. It stays the same within an hour, so the code on the page does not change while scanned.
 */
const HOUR_MS = 3_600_000

export type TelegramChatKind = "person" | "group"

const sign = async (token: string, kind: TelegramChatKind, until: string) =>
  (await hmacHex(token, `link:${kind}:${until}`)).slice(0, 32)

/** Open the bot, or put it into a group: Telegram hands the last part over with `/start`. */
export async function joinLinks(bot: { token: string; username: string }, now: number) {
  const until = ((Math.floor(now / HOUR_MS) + 2) * (HOUR_MS / 1000)).toString(36)
  const link = async (name: string, kind: TelegramChatKind) =>
    `https://t.me/${bot.username}?${name}=${until}-${await sign(bot.token, kind, until)}`
  return { joinUrl: await link("start", "person"), groupUrl: await link("startgroup", "group") }
}

/** Whether we wrote what came with a `/start`, lately and for such a chat. */
export async function isJoinLink(
  token: string,
  start: string,
  { kind, now }: { kind: TelegramChatKind; now: number },
): Promise<boolean> {
  const [, until = "", signature = ""] = /^([a-z0-9]{1,10})-([0-9a-f]{32})$/.exec(start) ?? []
  if (!until || Number.parseInt(until, 36) * 1000 < now) return false
  return constantTimeEqual(signature, await sign(token, kind, until))
}
