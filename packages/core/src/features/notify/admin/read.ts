// Read side of the admin notification screen: the type × language matrix and one effective template.
import { channels, notificationSettings, notificationTemplates } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { CtxActor } from "../../../ctx"
import { variableNames } from "../../../lib/templateVariables"
import type { Platform } from "../../../platform"
import { SMS_TYPES, type SmsType, smsSample } from "../sms/texts"
import { NOTIFICATION_TYPES, type NotificationTypeCode, toNotificationLang } from "../types"
import { type EffectiveTemplate, effectiveTemplate, requireType } from "./template"

export type NotificationAdminCtx = {
  platform: Pick<Platform, "db" | "atomic">
  channelId: number
  now: number
  actor: CtxActor
  requestId: string
}

export type NotificationListRow = {
  type: NotificationTypeCode
  lang: string
  channel: "email"
  enabled: boolean
  templateStored: boolean
}

/** One message to the buyer's phone; `sample` is its text in each of the shop's languages, with example data. */
export type SmsListRow = {
  type: SmsType
  enabled: boolean
  sample: Record<string, string>
}

export type NotificationList = {
  emailConfigured: boolean
  items: NotificationListRow[]
  sms: SmsListRow[]
}

/**
 * Every type × language of the request channel, its default language first, with settings and
 * stored-template flags. A language the shop left stays while it has a template of its own.
 */
export async function listNotifications(
  p: Pick<Platform, "db">,
  channelId: number,
  emailConfigured: boolean,
): Promise<NotificationList> {
  const [[channel], templates, settings] = await Promise.all([
    p.db
      .select({
        defaultLang: channels.defaultLang,
        langs: channels.langs,
        unpublishedLangs: channels.unpublishedLangs,
      })
      .from(channels)
      .where(eq(channels.id, channelId))
      .limit(1),
    p.db
      .select({ type: notificationTemplates.type, lang: notificationTemplates.lang })
      .from(notificationTemplates)
      .where(eq(notificationTemplates.salesChannelId, channelId)),
    p.db
      .select({
        type: notificationSettings.type,
        channel: notificationSettings.channel,
        enabled: notificationSettings.enabled,
      })
      .from(notificationSettings)
      .where(eq(notificationSettings.salesChannelId, channelId)),
  ])
  const stored = new Set(templates.map((row) => `${row.type}:${row.lang}`))
  const enabled = new Map(settings.map((row) => [`${row.channel}:${row.type}`, row.enabled]))

  const offered = channel
    ? [...new Set([channel.defaultLang, ...channel.langs, ...channel.unpublishedLangs])]
    : []
  const languages = [...new Set([...offered, ...templates.map((row) => row.lang)])]

  const items: NotificationListRow[] = []
  for (const definition of Object.values(NOTIFICATION_TYPES)) {
    for (const lang of languages) {
      for (const channel of definition.channels) {
        items.push({
          type: definition.code as NotificationTypeCode,
          lang,
          channel,
          enabled: enabled.get(`${channel}:${definition.code}`) ?? true,
          templateStored: stored.has(`${definition.code}:${lang}`),
        })
      }
    }
  }
  const sms = SMS_TYPES.map((type) => ({
    type,
    enabled: enabled.get(`sms:${type}`) ?? true,
    sample: Object.fromEntries(
      offered.map((lang) => [lang, smsSample(type, toNotificationLang(lang))]),
    ),
  }))
  return { emailConfigured, items, sms }
}

export type TemplateView = {
  subject: string
  html: string
  default: { subject: string; html: string }
  customized: boolean
  variables: string[]
}

/** Effective subject/html, the built-in default, customization flag and sample variable names. */
export async function getTemplate(
  p: Pick<Platform, "db">,
  input: { type: string; lang: string; channelId: number },
): Promise<TemplateView> {
  const definition = requireType(input.type)
  const effective: EffectiveTemplate = await effectiveTemplate(p.db, input)
  return {
    subject: effective.subject,
    html: effective.html,
    default: { subject: effective.defaultSubject, html: effective.defaultHtml },
    customized: effective.customized,
    variables: variableNames(definition.sample),
  }
}
