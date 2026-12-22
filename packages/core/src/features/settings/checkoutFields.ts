import { z } from "zod"
import type { Db, Platform } from "../../platform"
import type { AuditActor } from "../audit"
import { getSettings } from "./queries/getSettings"
import { setSetting } from "./queries/setSetting"
import { registerSetting } from "./registry"
import { resolveSetting } from "./resolveSetting"

export const CHECKOUT_FIELDS_KEY = "checkout.fields"

export const CHECKOUT_FIELD_NAMES = [
  "company",
  "addressLine2",
  "phone",
  "district",
  "state",
  "postalCode",
  "taxId",
] as const
export type CheckoutFieldName = (typeof CHECKOUT_FIELD_NAMES)[number]

export const checkoutFieldModes = ["required", "optional", "hidden"] as const
export type CheckoutFieldMode = (typeof checkoutFieldModes)[number]

export type CheckoutFields = Record<CheckoutFieldName, CheckoutFieldMode>

/** Today all configurable fields are optional; required structure fields stay fixed in code. */
export const DEFAULT_CHECKOUT_FIELDS: CheckoutFields = {
  company: "optional",
  addressLine2: "optional",
  phone: "optional",
  district: "optional",
  state: "optional",
  postalCode: "optional",
  taxId: "optional",
}

const mode = z.enum(checkoutFieldModes)
const checkoutFieldsSchema = z.object({
  company: mode,
  addressLine2: mode,
  phone: mode,
  district: mode,
  state: mode,
  postalCode: mode,
  // saved settings from before this field do not have it
  taxId: mode.default("optional"),
})
const scopes = ["global", "channel"] as const

registerSetting(CHECKOUT_FIELDS_KEY, {
  schema: checkoutFieldsSchema,
  default: DEFAULT_CHECKOUT_FIELDS,
  scopes,
})

/** Setting name → stored address key (`state` is the shipping form's `region`). */
const ADDRESS_KEY: Record<CheckoutFieldName, string> = {
  company: "company",
  addressLine2: "addressLine2",
  phone: "phone",
  district: "district",
  state: "region",
  postalCode: "postalCode",
  taxId: "taxId",
}

function readCheckoutFields(value: unknown): CheckoutFields {
  const parsed = checkoutFieldsSchema.safeParse(value)
  return parsed.success ? parsed.data : DEFAULT_CHECKOUT_FIELDS
}

/** Channel → global → code default; a stale or missing row keeps today's all-optional behaviour. */
export async function getCheckoutFields(db: Db, channelId: number): Promise<CheckoutFields> {
  const rows = await getSettings(db, [
    { scope: "global", scopeId: 0 },
    { scope: "channel", scopeId: channelId },
  ])
  return readCheckoutFields(resolveSetting(CHECKOUT_FIELDS_KEY, rows, channelId))
}

/** Applies a partial patch and writes the merged setting to the channel scope (audited). */
export async function updateCheckoutFields(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  patch: Partial<CheckoutFields>,
  now: number,
  actor: AuditActor,
): Promise<CheckoutFields> {
  const current = await getCheckoutFields(p.db, channelId)
  const next: CheckoutFields = { ...current }
  for (const name of CHECKOUT_FIELD_NAMES) {
    const value = patch[name]
    if (value !== undefined) next[name] = value
  }
  await setSetting(
    p,
    { scope: "channel", scopeId: channelId, key: CHECKOUT_FIELDS_KEY, value: next },
    now,
    actor,
  )
  return next
}

/** Removes hidden fields from an address input before format validation. */
export function stripHiddenCheckoutFields<T extends Record<string, unknown>>(
  address: T,
  fields: CheckoutFields,
): T {
  const out: Record<string, unknown> = { ...address }
  for (const name of CHECKOUT_FIELD_NAMES) {
    if (fields[name] === "hidden") delete out[ADDRESS_KEY[name]]
  }
  if (fields.taxId === "hidden") delete out.taxIdType
  return out as T
}

/** Names of required checkout fields that are blank in a parsed address. */
export function missingRequiredCheckoutFields(
  address: Record<string, unknown>,
  fields: CheckoutFields,
): CheckoutFieldName[] {
  return CHECKOUT_FIELD_NAMES.filter((name) => {
    if (fields[name] !== "required") return false
    const value = address[ADDRESS_KEY[name]]
    return (
      value === undefined || value === null || (typeof value === "string" && value.trim() === "")
    )
  })
}
