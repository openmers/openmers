import { hmacHex } from "../apps"
import { constantTimeEqual } from "../secrets"

/** Long enough to find the phone, short enough that a copied address is soon worth nothing. */
const LINK_MS = 86_400_000

const sign = async (token: string, until: string) =>
  (await hmacHex(token, `link:owner:${until}`)).slice(0, 32)

/** Opens the bot for whoever is to get the new orders: Telegram hands the last part over with `/start`. */
export async function joinLink(
  bot: { token: string; username: string },
  now: number,
): Promise<string> {
  const until = Math.floor((now + LINK_MS) / 1000).toString(36)
  return `https://t.me/${bot.username}?start=${until}-${await sign(bot.token, until)}`
}

/** Whether we wrote what came with a `/start`, and lately. */
export async function isJoinLink(token: string, start: string, now: number): Promise<boolean> {
  const [, until = "", signature = ""] = /^([a-z0-9]{1,10})-([0-9a-f]{32})$/.exec(start) ?? []
  if (!until || Number.parseInt(until, 36) * 1000 < now) return false
  return constantTimeEqual(signature, await sign(token, until))
}
