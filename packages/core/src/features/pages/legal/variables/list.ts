import type { PageAdminCtx } from "../../types"
import {
  ORDER_VARIABLES,
  SHOP_VARIABLES,
  type ShopVariableName,
  type VariableSource,
} from "./names"
import { loadShopValues } from "./shopValues"

export type PolicyVariable = {
  name: string
  label: string
  group: "shop" | "order"
  /** Settings the value comes from; null when no setting holds it. */
  source: VariableSource | null
  /** Null while nothing is set, and always for an order. */
  value: string | null
}

/** Every variable a policy text may hold, with what it stands for now. */
export async function listPolicyVariables(
  ctx: Pick<PageAdminCtx, "platform" | "channel" | "now">,
  lang: string,
): Promise<PolicyVariable[]> {
  const values = await loadShopValues(ctx.platform, ctx.channel.id, lang, ctx.now)
  const names = Object.keys(SHOP_VARIABLES) as ShopVariableName[]
  return [
    ...names.map((name) => {
      const { label, source } = SHOP_VARIABLES[name]
      return { name, label, group: "shop" as const, source, value: values[name] }
    }),
    ...Object.entries(ORDER_VARIABLES).map(([name, label]) => ({
      name,
      label,
      group: "order" as const,
      source: null,
      value: null,
    })),
  ]
}
