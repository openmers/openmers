import { channels, whatsappSends } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { hmacHex } from "../apps"
import { type CustomersCtx, withdrawWhatsapp } from "../customers"
import { constantTimeEqual } from "../secrets"
import { verifyToken, whatsappAppSecret, whatsappRow } from "./connection"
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

const report = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          field: z.string(),
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }).optional(),
            messages: z
              .array(
                z.object({
                  /** Missing for somebody who hides the number. */
                  from: z.string().optional(),
                  text: z.object({ body: z.string() }).optional(),
                }),
              )
              .default([]),
            statuses: z
              .array(
                z.object({
                  id: z.string(),
                  status: z.string(),
                  errors: z
                    .array(
                      z.object({
                        code: z.number(),
                        title: z.string().optional(),
                        error_data: z.object({ details: z.string().optional() }).optional(),
                      }),
                    )
                    .default([]),
                }),
              )
              .default([]),
          }),
        }),
      ),
    }),
  ),
})

/** Nobody uses WhatsApp with the number, or not in a version that takes such messages. */
const NOT_THERE = 131_026

async function channelOf(p: Pick<WhatsappPlatform, "db">, publicId: string) {
  const [channel] = await p.db
    .select({ id: channels.id })
    .from(channels)
    .where(eq(channels.publicId, publicId))
    .limit(1)
  return channel ? whatsappRow(p, channel.id) : null
}

/** Meta asks whether the address is ours before it reports there; the answer is what it sent along. */
export async function verifyWhatsappHook(
  p: Pick<WhatsappPlatform, "db" | "secrets">,
  asked: { channel: string; mode: string; token: string; challenge: string },
): Promise<string | null> {
  const row = await channelOf(p, asked.channel)
  if (!row || asked.mode !== "subscribe") return null
  const ours = await constantTimeEqual(asked.token, await verifyToken(p, row.channelId))
  return ours && /^[\w-]{1,200}$/.test(asked.challenge) ? asked.challenge : null
}

/**
 * What Meta reports: an answer such as STOP takes the number off, and a message that did not arrive is
 * marked. Returns false when the report is not signed with the app secret of this shop. Anything else
 * that is written is not kept.
 */
export async function receiveWhatsapp(
  ctx: CustomersCtx & { platform: WhatsappPlatform },
  sent: { channel: string; raw: string; signature: string },
): Promise<boolean> {
  const p = ctx.platform
  const row = await channelOf(p, sent.channel)
  if (!row) return false
  const expected = `sha256=${await hmacHex(await whatsappAppSecret(p, row.channelId), sent.raw)}`
  if (!(await constantTimeEqual(sent.signature, expected))) return false
  let body: unknown = null
  try {
    body = JSON.parse(sent.raw)
  } catch {}
  for (const { field, value } of report.safeParse(body).data?.entry.flatMap((e) => e.changes) ??
    []) {
    if (field !== "messages" || value.metadata?.phone_number_id !== row.phoneId) continue
    for (const { from = "", text } of value.messages)
      if (/^\d{8,15}$/.test(from) && saysStop(text?.body ?? ""))
        await withdrawWhatsapp(ctx, `+${from}`)
    for (const { id, status, errors } of value.statuses) {
      if (status !== "failed") continue
      const [why] = errors
      await p.db
        .update(whatsappSends)
        .set({
          status: why?.code === NOT_THERE ? "no_account" : "failed",
          error: (why?.error_data?.details ?? why?.title ?? "").slice(0, 300) || null,
        })
        .where(and(eq(whatsappSends.channelId, row.channelId), eq(whatsappSends.providerId, id)))
    }
  }
  return true
}
