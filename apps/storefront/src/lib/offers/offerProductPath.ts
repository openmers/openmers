import type { ShopClient } from "../api"
import { buildPath } from "../routes"
import type { BundleOffer } from "./bundleView"

/** Page of a product the offer is for, or `null` when the shop has none. */
export async function offerProductPath(
  { config, products }: BundleOffer,
  api: ShopClient,
  lang: string,
  defaultLang: string,
): Promise<string | null> {
  const [collection] = config.products.length > 0 ? [] : config.collections
  const slug =
    products[0]?.slug ??
    (await api.catalog.list({ limit: 24, ...(collection ? { collection } : {}) }).then(
      ({ items }) => items.find(({ product }) => !config.hiddenProducts.includes(product))?.slug,
      () => undefined,
    ))
  return slug ? buildPath({ lang, section: "products", slug }, defaultLang) : null
}
