import { z } from "zod"
import type { Db, Platform } from "../../platform"
import type { AuditActor } from "../audit"
import { getSettings } from "../settings/queries/getSettings"
import { setSetting } from "../settings/queries/setSetting"
import { registerSetting } from "../settings/registry"
import { resolveSetting } from "../settings/resolveSetting"

/** Channel setting; off by default. */
export const BLOG_COMMENTS_SETTING_KEY = "blog.comments"

registerSetting(BLOG_COMMENTS_SETTING_KEY, {
  schema: z.boolean(),
  default: false,
  scopes: ["channel", "global"],
})

export type BlogCommentsSettings = { enabled: boolean }

export async function getBlogCommentsSettings(
  db: Db,
  channelId: number,
): Promise<BlogCommentsSettings> {
  const rows = await getSettings(db, [
    { scope: "global", scopeId: 0 },
    { scope: "channel", scopeId: channelId },
  ])
  const value = resolveSetting(BLOG_COMMENTS_SETTING_KEY, rows, channelId)
  return { enabled: value === true }
}

export async function setBlogCommentsEnabled(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  enabled: boolean,
  now: number,
  actor: AuditActor,
): Promise<BlogCommentsSettings> {
  await setSetting(
    p,
    { scope: "channel", scopeId: channelId, key: BLOG_COMMENTS_SETTING_KEY, value: enabled },
    now,
    actor,
  )
  return { enabled }
}
