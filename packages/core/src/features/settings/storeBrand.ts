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

/** Where a customer's reply to a shop e-mail goes; "" = back to the sender address. */
export const STORE_CONTACT_EMAIL_KEY = "store.contact_email"

/** Company behind the shop, its phone and its tax and register numbers, for the legal texts. */
const STORE_LEGAL_NAME_KEY = "store.legal_name"
const STORE_PHONE_KEY = "store.phone"
const STORE_TAX_ID_KEY = "store.tax_id"

/** What the shop sells, per language: search engines and shared links show it for the home page. */
export const STORE_DESCRIPTION_KEY = "store.description"

const descriptionSchema = z.record(z.string().max(35), z.string().trim().max(300))
const addressSchema = z.string().trim().max(1000)
const lineSchema = z.string().trim().max(200)
const logoSchema = z.string().trim().max(64)
const contactEmailSchema = z.union([z.literal(""), z.email().max(254)])
const scopes = ["global", "channel"] as const

registerSetting(STORE_ADDRESS_KEY, { schema: addressSchema, default: "", scopes })
registerSetting(STORE_CONTACT_EMAIL_KEY, { schema: contactEmailSchema, default: "", scopes })
registerSetting(STORE_DESCRIPTION_KEY, { schema: descriptionSchema, default: {}, scopes })
for (const key of [STORE_LEGAL_NAME_KEY, STORE_PHONE_KEY, STORE_TAX_ID_KEY]) {
  registerSetting(key, { schema: lineSchema, default: "", scopes })
}
registerSetting(STORE_LOGO_KEY, { schema: logoSchema, default: "", scopes })

export type StoreBrand = {
  /** Language code → text; a language without one is left out. */
  description: Record<string, string>
  address: string
  contactEmail: string
  /** "" = the shop goes by its store name. */
  legalName: string
  phone: string
  taxId: string
  logoMediaId: string | null
  /** Public URL of the logo; null when unset or no longer a usable library image. */
  logoUrl: string | null
}

export type StoreBrandPatch = {
  description?: Record<string, string>
  address?: string
  contactEmail?: string
  legalName?: string
  phone?: string
  taxId?: string
  logoMediaId?: string | null
}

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

function read<T>(
  key: string,
  schema: z.ZodType<T>,
  rows: readonly SettingRow[],
  channelId: number,
  empty: T,
): T {
  const parsed = schema.safeParse(resolveSetting(key, rows, channelId))
  return parsed.success ? parsed.data : empty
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
  const address = read(STORE_ADDRESS_KEY, addressSchema, rows, channelId, "")
  const contactEmail = read(STORE_CONTACT_EMAIL_KEY, contactEmailSchema, rows, channelId, "")
  const logoMediaId = read(STORE_LOGO_KEY, logoSchema, rows, channelId, "") || null
  const description = read(STORE_DESCRIPTION_KEY, descriptionSchema, rows, channelId, {})
  const line = (key: string) => read(key, lineSchema, rows, channelId, "")
  const key = logoMediaId ? await logoKey(p.db, channelId, logoMediaId) : null
  return {
    description,
    address,
    contactEmail,
    legalName: line(STORE_LEGAL_NAME_KEY),
    phone: line(STORE_PHONE_KEY),
    taxId: line(STORE_TAX_ID_KEY),
    logoMediaId,
    logoUrl: key ? p.storage.url(key) : null,
  }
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
  const entries: [string, unknown][] = []
  if (patch.description !== undefined) {
    const written = Object.entries(patch.description).filter(([, text]) => text.trim())
    entries.push([STORE_DESCRIPTION_KEY, Object.fromEntries(written)])
  }
  if (patch.address !== undefined) entries.push([STORE_ADDRESS_KEY, patch.address])
  if (patch.contactEmail !== undefined) {
    entries.push([STORE_CONTACT_EMAIL_KEY, patch.contactEmail])
  }
  if (patch.legalName !== undefined) entries.push([STORE_LEGAL_NAME_KEY, patch.legalName])
  if (patch.phone !== undefined) entries.push([STORE_PHONE_KEY, patch.phone])
  if (patch.taxId !== undefined) entries.push([STORE_TAX_ID_KEY, patch.taxId])
  if (patch.logoMediaId !== undefined) entries.push([STORE_LOGO_KEY, patch.logoMediaId ?? ""])
  for (const [key, value] of entries) {
    await setSetting(p, { scope: "channel", scopeId: channelId, key, value }, now, actor)
  }
  return loadStoreBrand(p, channelId)
}
