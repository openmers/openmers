import { receiveTelegram } from "@openmers/core"
import type { Context } from "hono"
import type { AppEnv } from "../http/env"
import { apiError } from "../http/errors"

/**
 * `POST /hooks/telegram/<sales channel>`: Telegram tells what somebody wrote to the shop's bot. The
 * secret it was given is the proof. What we answer here, the bot says.
 */
export async function telegramHook(c: Context<AppEnv>) {
  const { platform, now, requestId, commerce } = c.get("apiContext")
  const reply = await receiveTelegram(
    {
      platform,
      now,
      orders: {
        requestId,
        methods: async () => {
          const { payments } = await commerce.get(now)
          return (id) => payments.all().find((method) => method.id === id)
        },
      },
    },
    {
      channel: c.req.param("channel") ?? "",
      raw: await c.req.text(),
      secret: c.req.header("x-telegram-bot-api-secret-token") ?? "",
    },
  )
  return reply === false ? apiError(c, 404, "NOT_FOUND") : c.json(reply ?? {}, 200)
}
