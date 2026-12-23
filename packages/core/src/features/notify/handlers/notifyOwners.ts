// Mails to the merchant: one row for every active super admin of a channel and every address the shop
// added for its staff.
import { adminRoleAssignments, adminUsers, roles } from "@openmers/db"
import { and, eq, isNull, or } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { SUPER_ADMIN_ROLE } from "../../auth"
import { getStaffEmails } from "../admin/staffEmails"
import type { NotificationLang, NotificationTypeCode } from "../types"
import { resolveChannel } from "./message"
import { buildNotifyStatements } from "./shared"

/** Active super-admins of this channel: an unscoped assignment, or one for the order's channel. */
async function superAdminEmails(p: Pick<Platform, "db">, channelId: number): Promise<string[]> {
  const rows = await p.db
    .selectDistinct({ email: adminUsers.email })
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
  return rows.map((row) => row.email.trim()).filter((email) => email.length > 0)
}

/**
 * `build` makes the snapshot in the shop's language, not the buyer's; `null` sends nothing. Nobody to
 * write to means nothing is written. A retried event reuses the deterministic ids and sends nothing twice.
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
    superAdminEmails(p, input.channelId),
    getStaffEmails(p.db, input.channelId),
  ])
  const known = new Set(owners.map((email) => email.toLowerCase()))
  const emails = [...owners, ...staff.filter((email) => !known.has(email))]
  if (emails.length === 0) return
  const lang = (await resolveChannel(p, input.channelId))?.lang ?? "en"
  const data = await input.build(lang)
  if (!data) return
  const rows = await Promise.all(
    emails.map((recipient) =>
      buildNotifyStatements(p, {
        now: ctx.now,
        sourcePublicId: input.sourcePublicId,
        type: input.type,
        salesChannelId: input.channelId,
        lang,
        recipient,
        data,
      }),
    ),
  )
  await p.atomic(rows.flat())
}
