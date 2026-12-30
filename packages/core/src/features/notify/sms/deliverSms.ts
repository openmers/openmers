import { notificationLog } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { errorReason } from "../../../lib/errorReason"
import type { DeliveryOptions } from "../handlers/delivery"
import { safeError, writeLog } from "../handlers/deliveryLog"
import { resolveChannel } from "../handlers/message"
import type { SmsSendResult } from "../ports/sms"
import { toNotificationLang } from "../types"
import { smsEnabled } from "./smsEnabled"
import { codeText, isSmsType, type OrderSmsData, smsText } from "./texts"

export type SmsOptions = Pick<DeliveryOptions, "sms">

/** Sends one SMS row; the same rules as e-mail: `sent` never sends again, an error is retried. */
export const deliverSms =
  ({ sms }: SmsOptions): JobHandler =>
  async (job, ctx) => {
    const p = ctx.platform
    const { type, recipient, data, salesChannelId, lang } = job.payload
    const { code } = (data ?? {}) as { code?: unknown }
    const isCode = type === "phone_code" && typeof code === "string"
    if (
      !(isCode || isSmsType(type)) ||
      typeof recipient !== "string" ||
      typeof salesChannelId !== "number"
    ) {
      throw new Error("sms message unreadable")
    }
    const [existing] = await p.db
      .select({ status: notificationLog.status })
      .from(notificationLog)
      .where(eq(notificationLog.outboxPublicId, job.publicId))
      .limit(1)
    if (existing?.status === "sent") return
    const channel = await resolveChannel(p, salesChannelId)
    if (!channel) return
    if (isSmsType(type) && !(await smsEnabled(p, channel.id, type))) return

    const log = {
      type,
      channel: "sms" as const,
      salesChannelId: channel.id,
      recipient,
      outboxPublicId: job.publicId,
      payload: job.payload,
      now: ctx.now,
      providerId: null,
      error: null,
    }
    const provider = await sms?.({ platform: p, now: ctx.now, channelId: channel.id })
    if (!provider) {
      await writeLog(p, { ...log, status: "skipped_no_provider" })
      return
    }
    let result: SmsSendResult
    try {
      result = await provider.send({
        to: recipient,
        text: isSmsType(type)
          ? smsText(type, toNotificationLang(lang), channel.name, data as OrderSmsData)
          : codeText(toNotificationLang(lang), channel.name, String(code)),
        idempotencyKey: job.publicId,
      })
    } catch (error) {
      await writeLog(p, {
        ...log,
        status: "failed",
        error: safeError(error, [recipient, ...(isCode ? [String(code)] : [])]),
      })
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
