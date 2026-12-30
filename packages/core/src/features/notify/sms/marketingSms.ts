import type { OutboxJob } from "../../../jobs/types"
import { errorReason } from "../../../lib/errorReason"
import type { AtomicStatement, Platform } from "../../../platform"
import type { DeliveryOptions } from "../handlers/delivery"
import { logStatement, safeError } from "../handlers/deliveryLog"
import { shopLink } from "../handlers/links"
import { UNSUBSCRIBE_PATH } from "../handlers/unsubscribe"
import type { SmsSendResult } from "../ports/sms"

type P = Platform

/** The app that may send advertising; a module of the server cannot tell the two apart. */
async function marketingSender(p: P, channelId: number, now: number, { sms }: DeliveryOptions) {
  const sender = await sms?.({ platform: p, now, channelId })
  return sender?.marketing ? sender : null
}

/** Why marketing by SMS cannot go out, in words for the admin; null when it can. */
export async function marketingSmsBlocker(
  p: P,
  channelId: number,
  now: number,
  delivery: DeliveryOptions,
): Promise<string | null> {
  if (!(await marketingSender(p, channelId, now, delivery)))
    return "set up an app that sends SMS first, such as OpenSMS"
  return (await stopLink(p, channelId, "cus_0", delivery))
    ? null
    : "The shop has no web address yet, so the unsubscribe link would not work"
}

/** The link that ends these messages, as short as it can be. */
export async function stopLink(
  p: Pick<Platform, "db">,
  channelId: number,
  customer: string,
  { unsubscribe, urls = {} }: DeliveryOptions,
): Promise<string | null> {
  const url = unsubscribe && (await shopLink(p, urls, channelId, UNSUBSCRIBE_PATH))
  if (!url) return null
  url.searchParams.set("token", await unsubscribe.signCustomer(customer))
  return url.toString()
}

export type MarketingSms = { channelId: number; phone: string; text: string; now: number }

export async function sendMarketingSms(
  p: P,
  { channelId, phone, text, now, id }: MarketingSms & { id: string },
  delivery: DeliveryOptions,
): Promise<SmsSendResult> {
  const sender = await marketingSender(p, channelId, now, delivery)
  if (!sender) throw new Error("no app sends SMS")
  return sender.send({ to: phone, text, idempotencyKey: id, kind: "marketing" })
}

/** One marketing SMS for one outbox job: sent, logged and counted; a failure is logged and retried. */
export async function smsOnce(
  p: P,
  sms: MarketingSms & {
    job: Pick<OutboxJob, "publicId">
    onSent: AtomicStatement
    /** Written instead when the number never gets it. */
    onRefused?: AtomicStatement
  },
  delivery: DeliveryOptions,
): Promise<void> {
  const { job, phone, channelId, now } = sms
  const log = (status: "sent" | "failed", providerId: string | null, error: string | null) =>
    logStatement(p, {
      type: "campaign",
      channel: "sms",
      salesChannelId: channelId,
      recipient: phone,
      outboxPublicId: job.publicId,
      now,
      status,
      providerId,
      error,
    })
  let result: SmsSendResult
  try {
    result = await sendMarketingSms(p, { ...sms, id: job.publicId }, delivery)
  } catch (error) {
    const reason = safeError(error, [phone])
    await p.atomic([log("failed", null, reason)])
    throw new Error(reason)
  }
  const written =
    "rejected" in result
      ? [
          log("failed", null, safeError(result.rejected, [phone])),
          ...(sms.onRefused ? [sms.onRefused] : []),
        ]
      : [log("sent", result.providerId, null), sms.onSent]
  // It is out, or refused for good: a failed write must not send it again.
  await p
    .atomic(written)
    .catch((error) =>
      console.warn(`[campaign] sent mark failed for ${job.publicId}: ${errorReason(error)}`),
    )
}
