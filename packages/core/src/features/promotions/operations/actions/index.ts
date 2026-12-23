import type { ActionDef } from "../../types"
import { buyXGetY } from "./buyXGetY"
import { lineAmount } from "./lineAmount"
import { linePercent } from "./linePercent"
import { orderAmount } from "./orderAmount"
import { shippingPercent } from "./shippingPercent"

/** Built-in actions, `code` → definition. */
export const BUILT_IN_ACTIONS: ReadonlyMap<string, ActionDef<never>> = new Map(
  [linePercent, lineAmount, orderAmount, shippingPercent, buyXGetY].map(
    (d) => [d.code, d as unknown as ActionDef<never>] as const,
  ),
)
