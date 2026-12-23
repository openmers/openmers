import { z } from "zod"
import type { Db, Platform } from "../../../platform"
import type { AuditActor } from "../../audit"
import { getSettings, registerSetting, resolveSetting, setSetting } from "../../settings"

const STAFF_EMAILS_KEY = "notifications.staffEmails"
const emailsSchema = z.array(z.email().max(254)).max(10)

registerSetting(STAFF_EMAILS_KEY, { schema: emailsSchema, default: [], scopes: ["channel"] })

/** Addresses that get the shop's own mails (new order, return request…) besides its owners. */
export async function getStaffEmails(db: Db, channelId: number): Promise<string[]> {
  const rows = await getSettings(db, [{ scope: "channel", scopeId: channelId }])
  const parsed = emailsSchema.safeParse(resolveSetting(STAFF_EMAILS_KEY, rows, channelId))
  return parsed.success ? parsed.data : []
}

/** Replaces the list, each address once (audited). */
export async function setStaffEmails(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  emails: readonly string[],
  now: number,
  actor: AuditActor,
): Promise<string[]> {
  const value = [...new Set(emails.map((email) => email.trim().toLowerCase()))]
  const key = STAFF_EMAILS_KEY
  await setSetting(p, { scope: "channel", scopeId: channelId, key, value }, now, actor)
  return value
}
