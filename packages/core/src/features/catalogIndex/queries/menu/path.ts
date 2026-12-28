import {
  type AddressSection,
  isShortAddress,
  type ShopAddresses,
  sectionName,
} from "@openmers/contract/shortAddress"

export type Section = AddressSection

/**
 * Storefront path for a resolved (lang, slug); the slug is always URI-encoded. The channel default
 * language is prefix-less; other channel languages live under `/{lang}/`.
 */
export function hrefOf(
  lang: string,
  section: Section,
  slug: string,
  defaultLang: string,
  addresses?: ShopAddresses,
): string {
  const prefix = lang.toLowerCase() === defaultLang.toLowerCase() ? "" : `/${lang}`
  if (isShortAddress(addresses, section, lang, slug)) return `${prefix}/${encodeURIComponent(slug)}`
  return `${prefix}/${sectionName(lang, section)}/${encodeURIComponent(slug)}`
}
