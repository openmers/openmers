import { receiveWhatsapp, verifyWhatsappHook } from "@openmers/core"
import type { Context } from "hono"
import type { AppEnv } from "../http/env"
import { apiError } from "../http/errors"

/** `GET /hooks/whatsapp/<sales channel>`: Meta asks whether it may report here. */
export async function whatsappHookCheck(c: Context<AppEnv>) {
  const challenge = await verifyWhatsappHook(c.get("apiContext").platform, {
    channel: c.req.param("channel") ?? "",
    mode: c.req.query("hub.mode") ?? "",
    token: c.req.query("hub.verify_token") ?? "",
    challenge: c.req.query("hub.challenge") ?? "",
  })
  return challenge === null ? apiError(c, 404, "NOT_FOUND") : c.text(challenge)
}

/**
 * `POST /hooks/whatsapp/<sales channel>`: Meta tells about an answer or a message that did not arrive.
 * Its signature is the proof; of answers only STOP and words like it change anything. Repeats change
 * nothing.
 */
export async function whatsappHook(c: Context<AppEnv>) {
  const { platform, now, requestId } = c.get("apiContext")
  const known = await receiveWhatsapp(
    { platform, now, requestId },
    {
      channel: c.req.param("channel") ?? "",
      raw: await c.req.text(),
      signature: c.req.header("x-hub-signature-256") ?? "",
    },
  )
  return known ? c.json({ ok: true }, 200) : apiError(c, 404, "NOT_FOUND")
}
