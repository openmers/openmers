import { z } from "zod"
import type { Db, Platform } from "../../platform"
import type { AuditActor } from "../audit"
import { getSettings } from "./queries/getSettings"
import { setSetting } from "./queries/setSetting"
import { registerSetting } from "./registry"
import { resolveSetting } from "./resolveSetting"

/** Settlement reads this row together with the reservation. */
export const CHECKOUT_OPTIONS_KEY = "checkout.options"

/**
 * No digit where the words meet the sequence, and none in the suffix: two orders could end up with
 * the same number otherwise. A prefix may not look like the year of a yearly number either.
 */
const checkoutOptionsSchema = z.object({
  tipping: z.boolean(),
  tipPercents: z.array(z.number().int().min(1).max(100)).max(4),
  /** Most pieces of one variant a shopper can put in the cart; `null` is no limit. */
  maxQuantity: z.number().int().min(1).max(9999).nullable(),
  orderPrefix: z
    .string()
    .regex(/^([A-Za-z0-9_-]{0,15}[A-Za-z_-])?$/)
    .refine((value) => !/\d{4}-$/.test(value)),
  orderSuffix: z.string().regex(/^[A-Za-z_-]{0,16}$/),
  /** The number carries the year and starts again with it. */
  orderYearly: z.boolean(),
})
export type CheckoutOptions = z.infer<typeof checkoutOptionsSchema>

const DEFAULTS: CheckoutOptions = {
  tipping: false,
  tipPercents: [10, 15, 20],
  maxQuantity: null,
  orderPrefix: "",
  orderSuffix: "",
  orderYearly: true,
}

registerSetting(CHECKOUT_OPTIONS_KEY, {
  schema: checkoutOptionsSchema,
  default: DEFAULTS,
  scopes: ["channel"],
})

export function readCheckoutOptions(value: unknown): CheckoutOptions {
  const parsed = checkoutOptionsSchema.safeParse(value)
  return parsed.success ? parsed.data : DEFAULTS
}

export async function getCheckoutOptions(db: Db, channelId: number): Promise<CheckoutOptions> {
  const rows = await getSettings(db, [{ scope: "channel", scopeId: channelId }])
  return readCheckoutOptions(resolveSetting(CHECKOUT_OPTIONS_KEY, rows, channelId))
}

/** Applies a partial patch and writes the merged setting to the channel scope (audited). */
export async function updateCheckoutOptions(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  patch: Partial<CheckoutOptions>,
  now: number,
  actor: AuditActor,
): Promise<CheckoutOptions> {
  const value = { ...(await getCheckoutOptions(p.db, channelId)), ...patch }
  const key = CHECKOUT_OPTIONS_KEY
  await setSetting(p, { scope: "channel", scopeId: channelId, key, value }, now, actor)
  return value
}
