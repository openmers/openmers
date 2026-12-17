import type { ShopClient } from "./api"
import { type CardModel, toCard } from "./present"

// Related products ("You may also like"): admin-managed cross-sell links, active and visible in the
// current channel. A failed read never breaks the product page; it simply renders nothing.

export async function loadRelatedProducts(
  api: ShopClient,
  productId: string | null | undefined,
  lang: string,
  defaultLang: string,
): Promise<CardModel[]> {
  if (!productId) return []
  try {
    const { items } = await api.catalog.related({ product: productId })
    return items.map((item) => toCard(item, lang, defaultLang))
  } catch {
    // Related products are decoration: a failed read must not break the product page.
    return []
  }
}
