// Reads an outbox payload into a delivery message, resolves the sales channel/language and renders
// subject/html/text. A stored template overrides the built-in type; its HTML body is reduced to a
// readable plain-text part so both parts agree, and the built-in text is only the fallback.
import { channels, notificationTemplates } from "@openmers/db"
import { and, desc, eq } from "drizzle-orm"
import type { Platform } from "../../../platform"
import {
  ADMIN_INVITE_EMAIL_EVENT,
  ADMIN_PASSWORD_RESET_EMAIL_EVENT,
  PASSWORD_RESET_EMAIL_EVENT,
  VERIFICATION_EMAIL_EVENT,
} from "../../auth"
import { renderSubject, renderTemplate } from "../template/engine"
import { layoutForChannel } from "../template/layout"
import { withPaymentFeeRow } from "../template/paymentFeeRow"
import {
  buildAdminInviteData,
  buildPasswordResetData,
  buildVerificationEmailData,
  defaultTemplates,
  type NotificationLang,
  notificationType,
  toNotificationLang,
} from "../types"

export type DeliveryMessage = {
  type: string
  channel: "email"
  recipient: string
  salesChannelId: number | null
  lang: unknown
  data: unknown
  /** Values that must never appear in the log: address, reset URL, token. */
  secrets: readonly string[]
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null
}

export function readMessage(
  payload: Record<string, unknown>,
  topic: string,
): DeliveryMessage | null {
  if (topic === ADMIN_INVITE_EMAIL_EVENT || topic === ADMIN_PASSWORD_RESET_EMAIL_EVENT) {
    const data = buildAdminInviteData(payload)
    if (data.email.length === 0) return null
    const token = typeof payload.token === "string" ? payload.token : ""
    return {
      type: topic === ADMIN_INVITE_EMAIL_EVENT ? "admin_invite" : "admin_password_reset",
      channel: "email",
      recipient: data.email,
      // Admin mail is not tied to a storefront; the default channel supplies layout and language.
      salesChannelId: null,
      lang: undefined,
      data,
      secrets: [data.email, token, data.url ?? ""],
    }
  }
  if (topic === PASSWORD_RESET_EMAIL_EVENT) {
    const data = buildPasswordResetData(payload)
    if (data.email.length === 0) return null
    const token = typeof payload.token === "string" ? payload.token : ""
    return {
      type: "password_reset",
      channel: "email",
      recipient: data.email,
      salesChannelId: asNumber(payload.salesChannelId),
      lang: payload.lang,
      data,
      secrets: [data.email, token, data.url ?? ""],
    }
  }
  if (topic === VERIFICATION_EMAIL_EVENT) {
    const data = buildVerificationEmailData(payload)
    if (data.email.length === 0) return null
    const token = typeof payload.token === "string" ? payload.token : ""
    return {
      type: "verification_email",
      channel: "email",
      recipient: data.email,
      salesChannelId: asNumber(payload.salesChannelId),
      lang: payload.lang,
      data,
      secrets: [data.email, token, data.url ?? ""],
    }
  }

  const type = typeof payload.type === "string" ? payload.type : ""
  const recipient = typeof payload.recipient === "string" ? payload.recipient.trim() : ""
  if (type.length === 0 || recipient.length === 0) return null
  // Only e-mail has a provider port today.
  if (payload.channel !== "email") return null
  const secrets = [recipient]
  if (typeof payload.data === "object" && payload.data !== null) {
    const record = payload.data as Record<string, unknown>
    for (const key of ["email", "token", "url"]) {
      if (typeof record[key] === "string") secrets.push(record[key] as string)
    }
  }
  return {
    type,
    channel: "email",
    recipient,
    salesChannelId: asNumber(payload.salesChannelId),
    lang: payload.lang,
    data: payload.data,
    secrets,
  }
}

export type ResolvedChannel = {
  id: number
  lang: NotificationLang
  name: string | null
  /** Path prefix of the shop's pages in `lang`; "" for the default or an unknown language. */
  langPath: (lang: unknown) => string
}

const channelColumns = {
  id: channels.id,
  defaultLang: channels.defaultLang,
  langs: channels.langs,
  name: channels.statementName,
}

function toResolved(row: {
  id: number
  defaultLang: string
  langs: string[]
  name: string | null
}): ResolvedChannel {
  return {
    id: row.id,
    lang: toNotificationLang(row.defaultLang),
    name: row.name,
    langPath: (lang) => {
      const match = row.langs.find((candidate) => candidate === lang)
      return match && match !== row.defaultLang ? `/${match}` : ""
    },
  }
}

/** `"Shop name" <address>`, so the inbox shows the shop; an address that already has a name is kept. */
export function namedSender(address: string, shopName: string | null): string {
  // quotes, backslashes and line breaks would end the quoted name (header injection)
  const name = (shopName ?? "").replace(/["\\\p{Cc}]+/gu, " ").trim()
  return name && !address.includes("<") ? `"${name}" <${address}>` : address
}

/** Explicit sales channel, else the default (or first) one; a channel carries the fallback language. */
export async function resolveChannel(
  p: Pick<Platform, "db">,
  salesChannelId: number | null,
): Promise<ResolvedChannel | null> {
  const query = p.db.select(channelColumns).from(channels)
  const [row] =
    salesChannelId !== null
      ? await query.where(eq(channels.id, salesChannelId)).limit(1)
      : await query.orderBy(desc(channels.isDefault), channels.id).limit(1)
  return row ? toResolved(row) : null
}

function decodeEntities(text: string): string {
  return (
    text
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      // last, so an escaped entity such as `&amp;lt;` is decoded only once
      .replace(/&amp;/gi, "&")
  )
}

/**
 * Reduces a stored HTML body to readable text. Anchors keep both the label and the URL so a link in
 * the HTML part still points somewhere in the plain-text part.
 */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(
        /<a\b[^>]*\bhref\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi,
        (_match: string, href: string, label: string) => {
          const text = label
            .replace(/<[^>]*>/g, "")
            .replace(/\s+/g, " ")
            .trim()
          return text.length > 0 && text !== href ? `${text} (${href})` : href
        },
      )
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/t[dh]>/gi, " ")
      .replace(/<\/(p|div|li|tr|dd|h[1-6])>/gi, "\n")
      .replace(/<[^>]*>/g, ""),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

export type Rendered = { subject: string; html: string; text: string }

export async function renderMessage(
  p: Pick<Platform, "db" | "storage">,
  input: {
    type: string
    lang: NotificationLang
    salesChannelId: number
    data: unknown
    /** Appended after the body (stored or built-in), so a stored template cannot drop it. */
    footer?: { html: string; text: string }
  },
): Promise<Rendered> {
  const definition = notificationType(input.type)
  if (!definition) throw new Error(`unknown notification type: ${input.type}`)
  const fallback = defaultTemplates(definition, input.lang)
  const [stored] = await p.db
    .select({ subject: notificationTemplates.subject, body: notificationTemplates.body })
    .from(notificationTemplates)
    .where(
      and(
        eq(notificationTemplates.type, input.type),
        eq(notificationTemplates.channel, "email"),
        eq(notificationTemplates.salesChannelId, input.salesChannelId),
        eq(notificationTemplates.lang, input.lang),
      ),
    )
    .limit(1)
  const own = stored?.body && withPaymentFeeRow(stored.body, input.lang)
  return {
    subject: renderSubject(stored?.subject || fallback.subject, input.data),
    html: await layoutForChannel(
      p,
      input.salesChannelId,
      renderTemplate(own || fallback.html, input.data, "html") + (input.footer?.html ?? ""),
      input.lang,
    ),
    text:
      (own
        ? htmlToText(renderTemplate(own, input.data, "html"))
        : renderTemplate(fallback.text, input.data, "text")) + (input.footer?.text ?? ""),
  }
}
