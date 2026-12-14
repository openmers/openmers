import { media, mediaChannels } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import type { Platform } from "../../platform"
import type { AuditActor } from "../audit"
import { getSettings } from "./queries/getSettings"
import { setSetting } from "./queries/setSetting"
import { registerSetting, SettingError } from "./registry"
import { resolveSetting, type SettingRow } from "./resolveSetting"

/** Store address and logo printed on documents and e-mails; empty values print nothing. */
export const STORE_ADDRESS_KEY = "store.address"
/** Media library public id of the logo; "" = no logo. */
export const STORE_LOGO_KEY = "store.logo_media_id"

const addressSchema = z.string().trim().max(1000)
const logoSchema = z.string().trim().max(64)
const scopes = ["global", "channel"] as const

registerSetting(STORE_ADDRESS_KEY, { schema: addressSchema, default: "", scopes })
registerSetting(STORE_LOGO_KEY, { schema: logoSchema, default: "", scopes })

export type StoreBrand = {
  address: string
  logoMediaId: string | null
  /** Public URL of the logo; null when unset or no longer a usable library image. */
  logoUrl: string | null
}

export type StoreBrandPatch = { address?: string; logoMediaId?: string | null }

/** Storage key of a ready public image in the channel's library, or null. */
async function logoKey(
  db: Platform["db"],
  channelId: number,
  publicId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ key: media.key, bucket: media.bucket, mime: media.mime })
    .from(media)
    .innerJoin(
      mediaChannels,
      and(eq(mediaChannels.mediaId, media.id), eq(mediaChannels.channelId, channelId)),
    )
    .where(and(eq(media.publicId, publicId), eq(media.status, "ready")))
    .limit(1)
  if (row?.bucket !== "public" || !(row.mime ?? "").startsWith("image/")) return null
  return row.key
}

function read(
  key: string,
  schema: z.ZodType<string>,
  rows: readonly SettingRow[],
  channelId: number,
): string {
  const parsed = schema.safeParse(resolveSetting(key, rows, channelId))
  return parsed.success ? parsed.data : ""
}

/** Channel → global → empty; a deleted or non-image logo resolves to no logo. */
export async function loadStoreBrand(
  p: Pick<Platform, "db" | "storage">,
  channelId: number,
): Promise<StoreBrand> {
  const rows = await getSettings(p.db, [
    { scope: "global", scopeId: 0 },
    { scope: "channel", scopeId: channelId },
  ])
  const address = read(STORE_ADDRESS_KEY, addressSchema, rows, channelId)
  const logoMediaId = read(STORE_LOGO_KEY, logoSchema, rows, channelId) || null
  const key = logoMediaId ? await logoKey(p.db, channelId, logoMediaId) : null
  return { address, logoMediaId, logoUrl: key ? p.storage.url(key) : null }
}

/** Writes only the present keys to the channel scope (audited); the logo must be a library image. */
export async function updateStoreBrand(
  p: Pick<Platform, "db" | "atomic" | "storage">,
  channelId: number,
  patch: StoreBrandPatch,
  now: number,
  actor: AuditActor,
): Promise<StoreBrand> {
  if (patch.logoMediaId && !(await logoKey(p.db, channelId, patch.logoMediaId))) {
    throw new SettingError("INVALID_SETTING", "logo must be a public image in this channel's media")
  }
  const entries: [string, string][] = []
  if (patch.address !== undefined) entries.push([STORE_ADDRESS_KEY, patch.address])
  if (patch.logoMediaId !== undefined) entries.push([STORE_LOGO_KEY, patch.logoMediaId ?? ""])
  for (const [key, value] of entries) {
    await setSetting(p, { scope: "channel", scopeId: channelId, key, value }, now, actor)
  }
  return loadStoreBrand(p, channelId)
}
