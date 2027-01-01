/** How a shop writes the addresses of its products and collections. */
export type ShopAddresses = {
  /** `/red-mug` instead of `/products/red-mug`. */
  short: boolean
  /** Language → collections that keep the long form, because a product has the same slug. */
  clashes: Record<string, string[]>
}

export type AddressSection = "products" | "collections" | "pages" | "blog"

// Mirrors `apps/storefront/src/lib/routes.ts`.
const SECTION_NAMES: Record<string, Record<AddressSection, string>> = {
  en: { products: "products", collections: "collections", pages: "pages", blog: "blog" },
  tr: { products: "urunler", collections: "koleksiyonlar", pages: "sayfalar", blog: "blog" },
  de: { products: "produkte", collections: "kollektionen", pages: "seiten", blog: "blog" },
  fr: { products: "produits", collections: "collections", pages: "pages", blog: "blog" },
  es: { products: "productos", collections: "colecciones", pages: "paginas", blog: "blog" },
}

/** The word a section has in addresses; unknown languages use the English one. */
export function sectionName(lang: string, section: AddressSection): string {
  const names = SECTION_NAMES[lang.toLowerCase()] ?? SECTION_NAMES.en
  return names?.[section] ?? section
}

const TAG_NAMES: Record<string, string> = {
  en: "tag",
  tr: "etiket",
  de: "schlagwort",
  fr: "etiquette",
  es: "etiqueta",
}

/** What a blog tag has before its slug: `blog/tag`. */
export const tagSectionName = (lang: string): string =>
  `${sectionName(lang, "blog")}/${TAG_NAMES[lang.toLowerCase()] ?? TAG_NAMES.en}`

/** First words of an address that already mean something, in every language of the shop's paths. */
const TAKEN = new Set(
  `products urunler produkte produits productos collections koleksiyonlar kollektionen colecciones
  pages sayfalar seiten paginas blog cart sepet warenkorb panier carrito
  checkout account search quick-order order apps discount s unsubscribe confirm-email store-closed
  visit offer offer-event offer-part offer-signup cart-drawer app-code app-run app-items app-add admin api rpc hooks healthz readyz uploads storage
  feed sitemap robots llms index 404 500`.split(/\s+/),
)

/** Whether an address begins with a word that belongs to the shop itself, such as its cart. */
export const isShopWord = (word: string) => TAKEN.has(word.toLowerCase())

/** The section a first word stands for, in the words of any language. */
export function sectionOf(word: string): AddressSection | undefined {
  const wanted = word.toLowerCase()
  for (const names of Object.values(SECTION_NAMES)) {
    for (const [section, name] of Object.entries(names)) {
      if (name === wanted) return section as AddressSection
    }
  }
  return undefined
}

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
