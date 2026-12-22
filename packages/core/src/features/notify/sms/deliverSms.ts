import { notificationLog } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { errorReason } from "../../../lib/errorReason"
import { safeError, writeLog } from "../handlers/deliveryLog"
import { resolveChannel } from "../handlers/message"
import type { SmsProvider, SmsSendResult } from "../ports/sms"
import { toNotificationLang } from "../types"
import { smsEnabled } from "./smsEnabled"
import { isSmsType, type OrderSmsData, smsText } from "./texts"

export type SmsOptions = {
  sms?: SmsProvider
  /** Sender name registered with the provider. */
  smsFrom?: string
}

/** Sends one SMS row; the same rules as e-mail: `sent` never sends again, an error is retried. */
export const deliverSms =
  ({ sms, smsFrom = "" }: SmsOptions): JobHandler =>
  async (job, ctx) => {
    const p = ctx.platform
    const { type, recipient, data, salesChannelId, lang } = job.payload
    if (!isSmsType(type) || typeof recipient !== "string" || typeof salesChannelId !== "number") {
      throw new Error("sms message unreadable")
    }
    const [existing] = await p.db
      .select({ status: notificationLog.status })
      .from(notificationLog)
      .where(eq(notificationLog.outboxPublicId, job.publicId))
      .limit(1)
    if (existing?.status === "sent") return
    const channel = await resolveChannel(p, salesChannelId)
    if (!channel || !(await smsEnabled(p, channel.id, type))) return

    const log = {
      type,
      channel: "sms" as const,
      salesChannelId: channel.id,
      recipient,
      outboxPublicId: job.publicId,
      now: ctx.now,
      providerId: null,
      error: null,
    }
    if (!sms) {
      await writeLog(p, { ...log, status: "skipped_no_provider" })
      return
    }
    let result: SmsSendResult
    try {
      result = await sms.send({
        to: recipient,
        from: smsFrom,
        text: smsText(type, toNotificationLang(lang), channel.name, data as OrderSmsData),
        idempotencyKey: job.publicId,
      })
    } catch (error) {
      await writeLog(p, { ...log, status: "failed", error: safeError(error, [recipient]) })
      throw error
    }
    // The message is out (or refused for good): a failed log write must not send it again.
    await writeLog(
      p,
      "rejected" in result
        ? { ...log, status: "failed", error: safeError(result.rejected, [recipient]) }
        : { ...log, status: "sent", providerId: result.providerId },
    ).catch((error) =>
      console.warn(`[notify.sms] log write failed for ${job.publicId}: ${errorReason(error)}`),
    )
  }
