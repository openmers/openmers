import { z } from "zod"
import type { Db, Platform } from "../../platform"
import type { AuditActor } from "../audit"
import { getSettings } from "../settings/queries/getSettings"
import { setSetting } from "../settings/queries/setSetting"
import { registerSetting } from "../settings/registry"
import { resolveSetting } from "../settings/resolveSetting"

/** Channel setting; off by default. */
export const BLOG_COMMENTS_SETTING_KEY = "blog.comments"
/** Channel setting; on by default. */
export const BLOG_COMMENT_NOTIFY_SETTING_KEY = "blog.commentNotify"

registerSetting(BLOG_COMMENTS_SETTING_KEY, {
  schema: z.boolean(),
  default: false,
  scopes: ["channel", "global"],
})
registerSetting(BLOG_COMMENT_NOTIFY_SETTING_KEY, {
  schema: z.boolean(),
  default: true,
  scopes: ["channel", "global"],
})

export type BlogCommentsSettings = { enabled: boolean; commentNotify: boolean }

export async function getBlogCommentsSettings(
  db: Db,
  channelId: number,
): Promise<BlogCommentsSettings> {
  const rows = await getSettings(db, [
    { scope: "global", scopeId: 0 },
    { scope: "channel", scopeId: channelId },
  ])
  const value = resolveSetting(BLOG_COMMENTS_SETTING_KEY, rows, channelId)
  const notify = resolveSetting(BLOG_COMMENT_NOTIFY_SETTING_KEY, rows, channelId)
  return { enabled: value === true, commentNotify: notify !== false }
}

export async function setBlogCommentsSettings(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  settings: BlogCommentsSettings,
  now: number,
  actor: AuditActor,
): Promise<BlogCommentsSettings> {
  await setSetting(
    p,
    {
      scope: "channel",
      scopeId: channelId,
      key: BLOG_COMMENTS_SETTING_KEY,
      value: settings.enabled,
    },
    now,
    actor,
  )
  await setSetting(
    p,
    {
      scope: "channel",
      scopeId: channelId,
      key: BLOG_COMMENT_NOTIFY_SETTING_KEY,
      value: settings.commentNotify,
    },
    now,
    actor,
  )
  return settings
}

/** Compatibility helper: changes only the comments toggle and keeps the notify preference. */
export async function setBlogCommentsEnabled(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  enabled: boolean,
  now: number,
  actor: AuditActor,
): Promise<BlogCommentsSettings> {
  const current = await getBlogCommentsSettings(p.db, channelId)
  return setBlogCommentsSettings(p, channelId, { ...current, enabled }, now, actor)
}
