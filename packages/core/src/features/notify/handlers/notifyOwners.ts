// Mails to the merchant: one row for every active super admin of a channel and every address the shop
// added for its staff.
import { adminRoleAssignments, adminUsers, roles } from "@openmers/db"
import { and, eq, isNull, or } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { SUPER_ADMIN_ROLE } from "../../auth"
import { getStaffEmails } from "../admin/staffEmails"
import { type NotificationLang, type NotificationTypeCode, toNotificationLang } from "../types"
import { resolveChannel } from "./message"
import { buildNotifyStatements } from "./shared"

type Recipient = { email: string; lang: string | null }

/** Active super-admins of this channel: an unscoped assignment, or one for the order's channel. */
async function superAdmins(p: Pick<Platform, "db">, channelId: number): Promise<Recipient[]> {
  const rows = await p.db
    .selectDistinct({ email: adminUsers.email, lang: adminUsers.lang })
    .from(adminUsers)
    .innerJoin(adminRoleAssignments, eq(adminRoleAssignments.adminUserId, adminUsers.id))
    .innerJoin(roles, eq(roles.id, adminRoleAssignments.roleId))
    .where(
      and(
        eq(roles.code, SUPER_ADMIN_ROLE),
        eq(adminUsers.status, "active"),
        or(isNull(adminRoleAssignments.channelId), eq(adminRoleAssignments.channelId, channelId)),
      ),
    )
  return rows.map((row) => ({ ...row, email: row.email.trim() })).filter((row) => row.email !== "")
}

/**
 * `build` makes the snapshot in the language the admin chose, else the shop's, never the buyer's; `null`
 * sends nothing. Nobody to write to means nothing is written. A retried event reuses the deterministic ids and sends nothing twice.
 */
export async function notifyOwners(
  ctx: { platform: Platform; now: number },
  input: {
    sourcePublicId: string
    type: NotificationTypeCode
    channelId: number
    build: (lang: NotificationLang) => Promise<Record<string, unknown> | null>
  },
): Promise<void> {
  const p = ctx.platform
  const [owners, staff] = await Promise.all([
    superAdmins(p, input.channelId),
    getStaffEmails(p.db, input.channelId),
  ])
  const known = new Set(owners.map((owner) => owner.email.toLowerCase()))
  const recipients: Recipient[] = [
    ...owners,
    ...staff.filter((email) => !known.has(email)).map((email) => ({ email, lang: null })),
  ]
  if (recipients.length === 0) return
  const shopLang = (await resolveChannel(p, input.channelId))?.lang ?? "en"
  const snapshots = new Map<NotificationLang, ReturnType<typeof input.build>>()
  const rows = await Promise.all(
    recipients.map(async (recipient) => {
      const lang = recipient.lang ?? shopLang
      const locale = toNotificationLang(lang)
      const snapshot = snapshots.get(locale) ?? input.build(locale)
      snapshots.set(locale, snapshot)
      const data = await snapshot
      if (!data) return []
      return buildNotifyStatements(p, {
        now: ctx.now,
        sourcePublicId: input.sourcePublicId,
        type: input.type,
        salesChannelId: input.channelId,
        lang,
        recipient: recipient.email,
        data,
      })
    }),
  )
  const statements = rows.flat()
  if (statements.length > 0) await p.atomic(statements)
}
