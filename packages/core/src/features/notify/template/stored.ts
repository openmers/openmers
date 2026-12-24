import { notificationTemplates } from "@openmers/db"
import { and, eq, inArray } from "drizzle-orm"
import type { Db } from "../../../platform"
import { toNotificationLang } from "../types"

export type StoredTemplate = { subject: string | null; body: string }

/**
 * What the shop wrote for a mail in a language (`own`). `base` stands in while that is missing: its
 * text in the language we have messages in, so `tr-TR` reads `tr` and a language of its own English.
 */
export async function storedTemplates(
  db: Pick<Db, "select">,
  target: { type: string; lang: string; channelId: number },
): Promise<{ own?: StoredTemplate; base?: StoredTemplate }> {
  const locale = toNotificationLang(target.lang)
  const rows = await db
    .select({
      lang: notificationTemplates.lang,
      subject: notificationTemplates.subject,
      body: notificationTemplates.body,
    })
    .from(notificationTemplates)
    .where(
      and(
        eq(notificationTemplates.type, target.type),
        eq(notificationTemplates.channel, "email"),
        eq(notificationTemplates.salesChannelId, target.channelId),
        inArray(notificationTemplates.lang, [target.lang, locale]),
      ),
    )
  return {
    own: rows.find((row) => row.lang === target.lang),
    base: target.lang === locale ? undefined : rows.find((row) => row.lang === locale),
  }
}
