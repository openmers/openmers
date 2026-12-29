import { channels } from "@openmers/db"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { hmacHex } from "../apps"
import { type CustomersCtx, withdrawWhatsapp } from "../customers"
import { constantTimeEqual } from "../secrets"
import { whatsappHookSecret, whatsappRow, whatsappServer } from "./connection"
import { phoneOf } from "./server"
import type { WhatsappPlatform } from "./types"

/** Case, accents and punctuation aside. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("ı", "i")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

const STOP = new Set(
  "STOP,UNSUBSCRIBE,CANCEL,END,QUIT,DUR,DURDUR,İPTAL,RET,ÇIK,إيقاف,إلغاء,توقف"
    .split(",")
    .map(plain),
)

/** The whole answer has to be such a word, so "do not stop now" changes nothing. */
export const saysStop = (text: string) => STOP.has(plain(text))

const received = z.object({
  event: z.literal("message.received"),
  data: z.object({
    from: z.string().max(100),
    senderPhone: z.string().nullish(),
    body: z.string().nullish(),
  }),
})

/**
 * What the WhatsApp server reports: an answer such as STOP takes the number off. Returns false when the
 * report does not come from the server of this shop. Anything else that is written is not kept.
 */
export async function receiveWhatsapp(
  ctx: CustomersCtx & { platform: WhatsappPlatform },
  report: { channel: string; raw: string; signature: string },
): Promise<boolean> {
  const p = ctx.platform
  const [channel] = await p.db
    .select({ id: channels.id })
    .from(channels)
    .where(eq(channels.publicId, report.channel))
    .limit(1)
  if (!channel || !(await whatsappRow(p, channel.id))) return false
  const expected = `sha256=${await hmacHex(await whatsappHookSecret(p, channel.id), report.raw)}`
  if (!(await constantTimeEqual(report.signature, expected))) return false
  let body: unknown = null
  try {
    body = JSON.parse(report.raw)
  } catch {}
  const { data } = received.safeParse(body)
  if (!data || !saysStop(data.data.body ?? "")) return true
  const { from, senderPhone } = data.data
  let digits: string | null = senderPhone ?? null
  if (from.endsWith("@c.us") || from.endsWith("@s.whatsapp.net"))
    digits = from.split("@")[0] ?? null
  else if (!digits && from.endsWith("@lid")) {
    const { server, sessionId } = await whatsappServer(p, channel.id)
    digits = await phoneOf(p, server, sessionId, from)
  }
  const number = digits?.replace(/\D/g, "")
  if (number) await withdrawWhatsapp(ctx, `+${number}`)
  return true
}
