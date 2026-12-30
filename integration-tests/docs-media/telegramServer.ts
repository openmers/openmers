import {
  FAKE_BOT_KEY,
  fakeTelegram,
  TELEGRAM_URL,
} from "../../packages/core/src/features/telegram/__testing__/fakeTelegram"
import type { Outside } from "../money/support/outside"

export { FAKE_BOT_KEY }

/** Puts Telegram with a bot into the outside world of a demo shop. */
export function withTelegram(outside: Outside) {
  const telegram = fakeTelegram()
  const answer = async (request: Request): Promise<Response> => {
    if (!request.url.startsWith(TELEGRAM_URL)) return outside.answer(request)
    const [status, body] = telegram.answer(
      request.url.slice(TELEGRAM_URL.length),
      await request.text(),
    )
    return Response.json(body, { status })
  }
  return { state: telegram.state, outside: { ...outside, answer } }
}
