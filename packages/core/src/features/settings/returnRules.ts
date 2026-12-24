import { z } from "zod"
import { registerSetting } from "./registry"
import { resolveSetting, type SettingRow } from "./resolveSetting"

export const RETURN_RULES_KEY = "returns.rules"

/**
 * What the shop keeps from the refund of a return that is not a legal withdrawal, and which products it
 * does not take back. The legal right of withdrawal stands whatever is set here.
 */
export const returnRulesSchema = z.object({
  /** Share of the goods' price that is kept. */
  restockingPercent: z.number().int().min(0).max(100),
  /** Fixed amount for sending the goods back, in the channel's default currency (minor units). */
  shippingFee: z.number().int().min(0).max(100_000_000),
  /** Products with this label are not taken back; empty = every product is. */
  finalSaleTag: z.string().trim().max(100),
})
export type ReturnRules = z.infer<typeof returnRulesSchema>

export const NO_RETURN_RULES: ReturnRules = {
  restockingPercent: 0,
  shippingFee: 0,
  finalSaleTag: "",
}

registerSetting(RETURN_RULES_KEY, {
  schema: returnRulesSchema,
  default: NO_RETURN_RULES,
  scopes: ["global", "channel"],
})

export function readReturnRules(
  rows: readonly SettingRow[],
  channelId: number | null,
): ReturnRules {
  const parsed = returnRulesSchema.safeParse(resolveSetting(RETURN_RULES_KEY, rows, channelId))
  return parsed.success ? parsed.data : NO_RETURN_RULES
}
