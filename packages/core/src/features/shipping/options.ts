import { z } from "zod"
import type { Db, Platform } from "../../platform"
import type { AuditActor } from "../audit"
import { getSettings, registerSetting, resolveSetting, setSetting } from "../settings"
import { estimatesSchema, NO_ESTIMATES } from "./delivery/estimate"
import { deliveryRuleSchema } from "./rules/schema"

/** `loadCartData` reads this row in its own round. */
export const SHIPPING_OPTIONS_KEY = "shipping.options"

const optionsSchema = z.object({
  /** Grams of box and filling added to every order's weight. */
  packageWeight: z.number().int().min(0).max(100_000),
  /** Send from a warehouse in the buyer's country before the warehouse order counts. */
  sameCountryFirst: z.boolean(),
  /** What the checkout does with the offered methods, in order. */
  rules: z.array(deliveryRuleSchema).max(50).default([]),
  estimates: estimatesSchema.default(NO_ESTIMATES),
})
export type ShippingOptions = z.infer<typeof optionsSchema>

const DEFAULTS: ShippingOptions = {
  packageWeight: 0,
  sameCountryFirst: false,
  rules: [],
  estimates: NO_ESTIMATES,
}

registerSetting(SHIPPING_OPTIONS_KEY, {
  schema: optionsSchema,
  default: DEFAULTS,
  scopes: ["channel"],
})

export function readShippingOptions(value: unknown): ShippingOptions {
  const parsed = optionsSchema.safeParse(value)
  return parsed.success ? parsed.data : DEFAULTS
}

export async function getShippingOptions(db: Db, channelId: number): Promise<ShippingOptions> {
  const rows = await getSettings(db, [{ scope: "channel", scopeId: channelId }])
  return readShippingOptions(resolveSetting(SHIPPING_OPTIONS_KEY, rows, channelId))
}

/** Applies a partial patch and writes the merged setting (audited). */
export async function updateShippingOptions(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  patch: Partial<ShippingOptions>,
  now: number,
  actor: AuditActor,
): Promise<ShippingOptions> {
  const value = { ...(await getShippingOptions(p.db, channelId)), ...patch }
  const key = SHIPPING_OPTIONS_KEY
  await setSetting(p, { scope: "channel", scopeId: channelId, key, value }, now, actor)
  return value
}
