import { Api, TelegramApiError } from "node-telegram-bot-api"
import { assertPublicHttps } from "../apps"
import { TelegramError, type TelegramPlatform } from "./types"

const TIMEOUT_MS = 20_000

/** Asks the Bot API of Telegram; what goes wrong comes back in words for the admin, without the key. */
export async function telegram<T>(
  p: Pick<TelegramPlatform, "outside">,
  token: string,
  ask: (api: Api) => Promise<T>,
): Promise<T> {
  const { outside } = p
  if (!outside)
    throw new TelegramError("INVALID_STATE", "this server is not set up to reach other services")
  // The outbox tries again later, so the library does not: a job must not wait here.
  const api = new Api(token, {
    timeoutMs: TIMEOUT_MS,
    maxRetries: 0,
    fetch: async (address, init = {}) => {
      const { url, addresses } = await assertPublicHttps(String(address), {
        resolve: (host) => outside.resolve(host),
      })
      const { status, headers, text } = await outside.fetch(
        url.toString(),
        { ...init, body: init.body ? String(init.body) : undefined, redirect: "manual" },
        addresses,
      )
      return new Response(text, { status, headers })
    },
  })
  try {
    return await ask(api)
  } catch (error) {
    if (!(error instanceof TelegramApiError))
      throw new TelegramError("NO_ANSWER", "Telegram could not be reached")
    const { errorCode, description, migrateToChatId: moved } = error
    if (errorCode === 401 || errorCode === 404)
      throw new TelegramError("INVALID_INPUT", "Telegram does not know this bot key", errorCode)
    const why = description.slice(0, 300)
    throw new TelegramError("NO_ANSWER", `Telegram answered: ${why}`, errorCode, moved?.toString())
  }
}
