// Delivery consumer (15-bildirimler §6): one rendered message per `notify` row. Settings decide
// whether the type/channel is on, a stored template overrides the built-in default, and
// `notification_log` keeps one upserted row per outbox id. `sent` never sends again; a provider
// error is logged redacted and rethrown so the outbox retries.

import { customers, notificationLog, notificationSettings } from "@openmers/db"
import { and, eq, isNotNull } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { errorReason } from "../../../lib/errorReason"
import type { Platform } from "../../../platform"
import { getAdminLanguage } from "../../auth"
import { canSendMarketing } from "../../customers"
import type { EmailConfirmSigner } from "../../emailConfirm"
import { loadStoreBrand } from "../../settings"
import type { EmailProvider, EmailSendResult } from "../ports/email"
import type { SmsSource } from "../ports/sms"
import { currentSender } from "../service"
import {
  EXPORT_LINK_TTL_SECONDS,
  exportObjectKeyOf,
  notificationType,
  toNotificationLang,
} from "../types"
import { agreementSection } from "./agreementSection"
import { safeError, writeLog } from "./deliveryLog"
import type { SiteUrls } from "./links"
import { namedSender, readMessage, renderMessage, resolveChannel } from "./message"
import { orderInfoSection } from "./orderInfoSection"
import { withOrderLink } from "./orderLink"
import { marketingFooter, type UnsubscribeTokenSigner } from "./unsubscribe"

const FALLBACK_FROM = "no-reply@localhost"

export type DeliveryOptions = {
  email?: EmailProvider
  from?: string
  /** Signs unsubscribe tokens; marketing types are not sent without it. */
  unsubscribe?: UnsubscribeTokenSigner
  /** Signs the link of a confirmation mail; none goes out without it. */
  confirm?: EmailConfirmSigner
  /** Configured addresses the links in a mail are built on. */
  urls?: SiteUrls
  /** Who sends text messages. */
  sms?: SmsSource
}

/**
 * `export_ready` carries only the object key; the short-lived link is signed here, at send time, so
 * it never lands in the outbox payload or the notification log.
 */
async function withExportLink(
  p: Pick<Platform, "storage">,
  type: string,
  data: unknown,
  now: number,
): Promise<unknown> {
  if (type !== "export_ready") return data
  const objectKey = exportObjectKeyOf(data)
  if (!objectKey) return data
  const url = await p.storage.signedUrl(objectKey, {
    method: "GET",
    expiresIn: EXPORT_LINK_TTL_SECONDS,
    now,
  })
  return { ...(data as Record<string, unknown>), url }
}

/** A hard-bounced customer address (`applyBounce`) gets no further mail; other recipients pass. */
export async function isBounced(p: Pick<Platform, "db">, recipient: string): Promise<boolean> {
  // same normalization as customers.email_normalized
  const normalized = recipient.normalize("NFC").trim().toLowerCase()
  const [row] = await p.db
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.emailNormalized, normalized), isNotNull(customers.emailBouncedAt)))
    .limit(1)
  return row !== undefined
}

/** `notify.send` and `customer.password_reset` share this handler. */
export function createDeliveryHandler(options: DeliveryOptions = {}): JobHandler {
  return async (job, ctx) => {
    const message = readMessage(job.payload, job.topic)
    // An unreadable row (e.g. a dead row whose secrets were scrubbed) must fail, not count as sent.
    if (!message) throw new Error(`notify message unreadable for ${job.topic}`)
    const definition = notificationType(message.type)
    if (!definition) return
    const p = ctx.platform

    const channel = await resolveChannel(p, message.salesChannelId)
    if (!channel) return

    const [existing] = await p.db
      .select({ status: notificationLog.status })
      .from(notificationLog)
      .where(eq(notificationLog.outboxPublicId, job.publicId))
      .limit(1)
    if (existing?.status === "sent") return

    const [setting] = await p.db
      .select({ enabled: notificationSettings.enabled })
      .from(notificationSettings)
      .where(
        and(
          eq(notificationSettings.salesChannelId, channel.id),
          eq(notificationSettings.type, message.type),
          eq(notificationSettings.channel, message.channel),
        ),
      )
      .limit(1)
    if (setting && !setting.enabled) return
    if (await isBounced(p, message.recipient)) return
    // Consent can be withdrawn after enqueue. Back-in-stock answers the shopper's own request and
    // is not consent-gated.
    if (
      definition.marketing &&
      message.type !== "back_in_stock" &&
      !(await canSendMarketing(p, message.recipient))
    ) {
      return
    }

    const log = {
      type: message.type,
      channel: message.channel,
      salesChannelId: channel.id,
      recipient: message.recipient,
      outboxPublicId: job.publicId,
      payload: job.payload,
      now: ctx.now,
    }
    const sender = await currentSender(p, options)
    if (!sender) {
      await writeLog(p, { ...log, status: "skipped_no_provider", providerId: null, error: null })
      return
    }

    const parsed = definition.dataSchema.parse(message.data)
    const data = await withOrderLink(
      ctx,
      { salesChannelId: channel.id, data: parsed, langPath: channel.langPath(message.lang) },
      options.urls,
    )
    // The order's language wins, then the panel's for a mail to an admin, then the channel's.
    const chosen =
      message.lang ??
      (message.salesChannelId === null
        ? await getAdminLanguage(p.db, { email: message.recipient })
        : null)
    const lang = typeof chosen === "string" ? chosen : channel.lang
    const footer = definition.marketing
      ? await marketingFooter(p, {
          signer: options.unsubscribe,
          salesChannelId: channel.id,
          recipient: message.recipient,
          lang: toNotificationLang(lang),
          urls: options.urls,
        })
      : null
    // Marketing mail without a working unsubscribe link is never sent.
    if (definition.marketing && !footer) return
    const sections = [
      await orderInfoSection(p, message.type, parsed),
      footer ?? (await agreementSection(ctx, message.type, parsed)),
    ].filter((section) => section !== null)
    const rendered = await renderMessage(p, {
      type: message.type,
      lang,
      salesChannelId: channel.id,
      data: await withExportLink(p, message.type, data, ctx.now),
      footer: {
        html: sections.map(({ html }) => html).join(""),
        text: sections.map(({ text }) => text).join(""),
      },
    })
    const { contactEmail } = await loadStoreBrand(p, channel.id)
    let result: EmailSendResult
    try {
      result = await sender.email.send({
        to: message.recipient,
        from: namedSender(sender.from ?? FALLBACK_FROM, channel.name),
        ...(contactEmail ? { replyTo: contactEmail } : {}),
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        idempotencyKey: job.publicId,
        ...(footer ? { headers: footer.headers } : {}),
      })
    } catch (error) {
      await writeLog(p, {
        ...log,
        status: "failed",
        providerId: null,
        error: safeError(error, message.secrets),
      })
      throw error
    }
    // The mail is out: a failed log write must not fail the job, or the retry would send it again.
    await writeLog(p, { ...log, status: "sent", providerId: result.providerId, error: null }).catch(
      (error) =>
        console.warn(
          `[notify.delivery] sent log write failed for ${job.publicId}: ${errorReason(error)}`,
        ),
    )
  }
}
