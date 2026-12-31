import { createShopApi } from "../api"
import { type ProductModel, toProduct } from "../present"
import { buildPath } from "../routes"

export type OfferProduct = ProductModel & { id: string; href: string }

/** The products a sales tool shows, as their pages have them; one that fails to load is left out. */
export async function loadOfferProducts(
  products: { id: string; slug: string }[],
  lang: string,
  defaultLang: string,
): Promise<OfferProduct[]> {
  const api = createShopApi(lang)
  const loaded = await Promise.all(
    products.map(({ id, slug }) =>
      api.catalog.product({ slug }).then(
        ({ product }) => ({
          ...toProduct(product, lang),
          id,
          href: buildPath({ lang, section: "products", slug }, defaultLang),
        }),
        () => null,
      ),
    ),
  )
  return loaded.flatMap((product) => product ?? [])
}

/** The one variant that can be put into the cart without asking the buyer anything. */
export const onlyVariant = ({ variants, personalization }: ProductModel) =>
  variants.length === 1 && !personalization && variants[0]?.inStock ? variants[0] : null
