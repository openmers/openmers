import type { ShopClient } from "../api"
import { buildPath } from "../routes"
import type { ShopOffer } from "./loadOffers"

type Scope = {
  products: string[]
  collections: string[]
  hiddenProducts?: string[]
  mode?: string
  items?: { product: string }[]
}

/** Page of a product the offer is for, or `null` when the shop has none. */
export async function offerProductPath(
  { config, products }: Pick<ShopOffer, "products"> & { config: Scope },
  api: ShopClient,
  lang: string,
  defaultLang: string,
): Promise<string | null> {
  const wanted =
    config.mode === "set" ? (config.items ?? []).map(({ product }) => product) : config.products
  const [collection] = wanted.length > 0 ? [] : config.collections
  const slug =
    products.find(({ id }) => id === wanted[0])?.slug ??
    (await api.catalog.list({ limit: 24, ...(collection ? { collection } : {}) }).then(
      ({ items }) => items.find(({ product }) => !config.hiddenProducts?.includes(product))?.slug,
      () => undefined,
    ))
  return slug ? buildPath({ lang, section: "products", slug }, defaultLang) : null
}
