import { z } from "zod"
import type { Db } from "../../platform"
import { getSettings, type ScopeRef } from "./queries/getSettings"
import { registerSetting } from "./registry"
import { resolveSetting, type SettingRow } from "./resolveSetting"
import { NO_RETURN_RULES, type ReturnRules, readReturnRules } from "./returnRules"

/** Per-channel return settings (10-kargo §3); values fall back to these documented defaults. */
export type ReturnSettings = {
  /** Store return window in days, counted from delivery. */
  maxDays: number
  /** Customer-facing return policy text. */
  description: string
  /** Whether a shop customer may open a return. */
  customerCanRequest: boolean
  /** Skip `requested` and approve the return immediately. */
  autoApprove: boolean
  /** Move delivered orders to `completed` once the return window closes. */
  autoCompleteDelivered: boolean
  rules: ReturnRules
}

export const RETURN_SETTINGS_DEFAULTS: ReturnSettings = {
  maxDays: 14,
  description: "",
  customerCanRequest: true,
  autoApprove: false,
  autoCompleteDelivered: true,
  rules: NO_RETURN_RULES,
}

export const RETURN_MAX_DAYS_KEY = "returns.maxDays"
export const RETURN_DESCRIPTION_KEY = "returns.description"
export const RETURN_CUSTOMER_CAN_REQUEST_KEY = "returns.customerCanRequest"
export const RETURN_AUTO_APPROVE_KEY = "returns.autoApprove"
export const RETURN_AUTO_COMPLETE_DELIVERED_KEY = "returns.autoCompleteDelivered"

export const maxDaysSchema = z.number().int().min(1).max(365)
export const descriptionSchema = z.string().max(4000)
export const flagSchema = z.boolean()
const scopes = ["global", "channel"] as const

registerSetting(RETURN_MAX_DAYS_KEY, {
  schema: maxDaysSchema,
  default: RETURN_SETTINGS_DEFAULTS.maxDays,
  scopes,
})
registerSetting(RETURN_DESCRIPTION_KEY, {
  schema: descriptionSchema,
  default: RETURN_SETTINGS_DEFAULTS.description,
  scopes,
})
registerSetting(RETURN_CUSTOMER_CAN_REQUEST_KEY, {
  schema: flagSchema,
  default: RETURN_SETTINGS_DEFAULTS.customerCanRequest,
  scopes,
})
registerSetting(RETURN_AUTO_APPROVE_KEY, {
  schema: flagSchema,
  default: RETURN_SETTINGS_DEFAULTS.autoApprove,
  scopes,
})
registerSetting(RETURN_AUTO_COMPLETE_DELIVERED_KEY, {
  schema: flagSchema,
  default: RETURN_SETTINGS_DEFAULTS.autoCompleteDelivered,
  scopes,
})

export type LoadedReturnSettings = {
  settings: ReturnSettings
  /** Whether a store actually wrote `returns.maxDays`; unset keeps the old `other` window. */
  maxDaysConfigured: boolean
}

function readSetting<T>(
  key: string,
  schema: z.ZodType<T>,
  fallback: T,
  rows: readonly SettingRow[],
  channelId: number | null,
): T {
  const parsed = schema.safeParse(resolveSetting(key, rows, channelId))
  return parsed.success ? parsed.data : fallback
}

function isConfigured(key: string, rows: readonly SettingRow[], channelId: number | null): boolean {
  return rows.some(
    (row) =>
      row.key === key &&
      (row.scope === "global" ||
        (channelId !== null && row.scope === "channel" && row.scopeId === channelId)),
  )
}

/** Channel → global → code default, validated per key so a stale row falls back safely. */
export async function loadReturnSettings(
  db: Db,
  channelId: number | null,
): Promise<LoadedReturnSettings> {
  const refs: ScopeRef[] = [{ scope: "global", scopeId: 0 }]
  if (channelId !== null) refs.push({ scope: "channel", scopeId: channelId })
  const rows = await getSettings(db, refs)
  return {
    settings: {
      maxDays: readSetting(
        RETURN_MAX_DAYS_KEY,
        maxDaysSchema,
        RETURN_SETTINGS_DEFAULTS.maxDays,
        rows,
        channelId,
      ),
      description: readSetting(
        RETURN_DESCRIPTION_KEY,
        descriptionSchema,
        RETURN_SETTINGS_DEFAULTS.description,
        rows,
        channelId,
      ),
      customerCanRequest: readSetting(
        RETURN_CUSTOMER_CAN_REQUEST_KEY,
        flagSchema,
        RETURN_SETTINGS_DEFAULTS.customerCanRequest,
        rows,
        channelId,
      ),
      autoApprove: readSetting(
        RETURN_AUTO_APPROVE_KEY,
        flagSchema,
        RETURN_SETTINGS_DEFAULTS.autoApprove,
        rows,
        channelId,
      ),
      autoCompleteDelivered: readSetting(
        RETURN_AUTO_COMPLETE_DELIVERED_KEY,
        flagSchema,
        RETURN_SETTINGS_DEFAULTS.autoCompleteDelivered,
        rows,
        channelId,
      ),
      rules: readReturnRules(rows, channelId),
    },
    maxDaysConfigured: isConfigured(RETURN_MAX_DAYS_KEY, rows, channelId),
  }
}

export async function resolveReturnSettings(
  db: Db,
  channelId: number | null,
): Promise<ReturnSettings> {
  return (await loadReturnSettings(db, channelId)).settings
}
