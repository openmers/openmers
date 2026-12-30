import { hmacHex } from "../apps"
import { constantTimeEqual } from "../secrets"

/** Long enough to find the phone, short enough that a copied address is soon worth nothing. */
const LINK_MS = 86_400_000

/** Stands for the admin who gets the tests; everybody else has a public id with a `_` in it. */
export const TESTER = "test"
/** Before the id of an order whose buyer was signed in when the link was written. */
export const OWN = "own_"

const sign = async (token: string, who: string, until: string) =>
  (await hmacHex(token, `link:${who}:${until}`)).slice(0, 32)

/** Opens the bot and tells it who is there: Telegram hands the last part over with `/start`. */
export async function startLink(
  bot: { token: string; username: string },
  who: string,
  now: number,
): Promise<string> {
  const until = Math.floor((now + LINK_MS) / 1000).toString(36)
  return `https://t.me/${bot.username}?start=${who}-${until}-${await sign(bot.token, who, until)}`
}

/** Who a `/start` is from; null when we did not write it or it is too old. */
export async function readStart(token: string, start: string, now: number): Promise<string | null> {
  const [, who = "", until = "", signature = ""] =
    /^(\w{1,40})-([a-z0-9]{1,10})-([0-9a-f]{32})$/.exec(start) ?? []
  if (!who || Number.parseInt(until, 36) * 1000 < now) return null
  return (await constantTimeEqual(signature, await sign(token, who, until))) ? who : null
}
