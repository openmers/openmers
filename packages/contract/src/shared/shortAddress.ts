/** How a shop writes the addresses of its products and collections. */
export type ShopAddresses = {
  /** `/red-mug` instead of `/products/red-mug`. */
  short: boolean
  /** Language → collections that keep the long form, because a product has the same slug. */
  clashes: Record<string, string[]>
}

/** First words of an address that already mean something, in every language of the shop's paths. */
const TAKEN = new Set(
  `products urunler produkte produits productos collections koleksiyonlar kollektionen colecciones
  pages sayfalar seiten paginas blog cart sepet warenkorb panier carrito
  checkout account search quick-order order apps discount s unsubscribe confirm-email store-closed
  visit app-code app-run app-items app-add admin api rpc hooks healthz readyz uploads storage
  feed sitemap robots llms index 404 500`.split(/\s+/),
)

/** Whether the shop's own pages, a file or a language stand at `/slug` (or could one day). */
export function isTakenAddress(slug: string): boolean {
  return TAKEN.has(slug.toLowerCase()) || /[./]|^_|^[a-z]{2}(-[a-z]{2})?$/i.test(slug)
}

/** Whether a record stands right behind the domain in this shop. */
export function isShortAddress(
  addresses: ShopAddresses | undefined,
  section: string,
  lang: string,
  slug: string,
): boolean {
  if (!addresses?.short || isTakenAddress(slug)) return false
  if (section === "products") return true
  return section === "collections" && !addresses.clashes[lang]?.includes(slug)
}
