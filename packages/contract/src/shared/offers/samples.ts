import type { AfterConfig } from "./after"
import type { BundleConfig } from "./bundle"
import type { GiftConfig } from "./gift"
import type { OfferConfig, OfferKind } from "./index"
import type { PopupConfig } from "./popup"
import { type UpsellConfig, upsellItem } from "./upsell"

/** Kind → its settings with these products where the merchant has not chosen any; `null` when nothing is missing. */
const FILL: {
  [K in OfferKind]?: (config: OfferConfig<K>, ids: string[]) => OfferConfig<K> | null
} = {
  bundle: (config: BundleConfig, ids) => {
    if (config.mode === "set" && config.items.length === 0)
      return { ...config, items: ids.slice(0, 2).map((product) => ({ product, quantity: 1 })) }
    const open = config.products.length + config.collections.length === 0
    return config.mode === "mix" && open ? { ...config, products: ids } : null
  },
  upsell: (config: UpsellConfig, ids) =>
    config.items.length === 0
      ? { ...config, items: ids.slice(0, 3).map((product) => upsellItem.parse({ product })) }
      : null,
  gift: (config: GiftConfig, ids) =>
    config.product ? null : { ...config, product: ids.at(-1) ?? "", variant: "" },
  after: (config: AfterConfig, ids) =>
    config.steps.some(({ product }) => !product)
      ? {
          ...config,
          steps: config.steps.map((step, index) => ({
            ...step,
            product: step.product || (ids[index % Math.max(1, ids.length)] ?? ""),
          })),
        }
      : null,
  popup: (config: PopupConfig, ids) =>
    config.type === "products" && config.products.length === 0
      ? { ...config, products: ids.slice(0, 3) }
      : null,
}

type Fill = (config: Record<string, unknown>, ids: string[]) => Record<string, unknown> | null

/** For previews only: what is live never shows a product nobody chose. */
export const withSamples = (
  kind: OfferKind,
  config: Record<string, unknown>,
  ids: string[],
): Record<string, unknown> => (FILL[kind] as Fill | undefined)?.(config, ids) ?? config

/** Whether it shows products and none are chosen yet. */
export const needsSamples = (kind: OfferKind, config: Record<string, unknown>) =>
  withSamples(kind, config, []) !== config
