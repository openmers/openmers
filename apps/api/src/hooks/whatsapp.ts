import { receiveWhatsapp } from "@openmers/core"
import type { Context } from "hono"
import type { AppEnv } from "../http/env"
import { apiError } from "../http/errors"

/**
 * `POST /hooks/whatsapp/<sales channel>`: the shop's WhatsApp server tells about an answer. Its
 * signature is the proof; only STOP and words like it change anything. Repeats change nothing.
 */
export async function whatsappHook(c: Context<AppEnv>) {
  const { platform, now, requestId } = c.get("apiContext")
  const known = await receiveWhatsapp(
    { platform, now, requestId },
    {
      channel: c.req.param("channel") ?? "",
      raw: await c.req.text(),
      signature: c.req.header("x-openwa-signature") ?? "",
    },
  )
  return known ? c.json({ ok: true }, 200) : apiError(c, 404, "NOT_FOUND")
}
