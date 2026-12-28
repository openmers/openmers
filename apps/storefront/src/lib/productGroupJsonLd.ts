import type { ProductModel, VariantModel } from "./present"
import { isGtin } from "./productFeed"
import { absoluteUrl, type ProductJsonLdInput, priceValue, productJsonLd } from "./structuredData"
import { variantAddresses } from "./variantAddress"

const SCHEMA = "https://schema.org"

/** The options search engines have a property for, by what shops call them. */
const KNOWN: Record<string, RegExp> = {
  color: /^(colou?rs?|renk(ler)?|لون|اللون)$/,
  size: /^(sizes?|beden|numara|boyut|ölçü|مقاس|المقاس|الحجم)$/,
  material: /^(materials?|fabric|malzeme|kumaş|materyal|المادة|الخامة)$/,
  pattern: /^(patterns?|desen|النقش)$/,
}

function propertyOf(option: ProductModel["options"][number]): string | undefined {
  const names = [option.code, option.name].map((name) => name.trim().toLocaleLowerCase("tr"))
  return Object.keys(KNOWN).find((key) => names.some((name) => KNOWN[key]?.test(name)))
}

/**
 * A product with variants as search engines want it: one group at the plain address, and every
 * variant with its own address, price, stock and picture.
 */
export function productGroupJsonLd(input: ProductJsonLdInput): Record<string, unknown> {
  const { product, canonicalUrl, origin } = input
  const { offers: _offers, sku: _sku, gtin: _gtin, ...shared } = productJsonLd(input)
  const properties = product.options.map((option) => ({ option, property: propertyOf(option) }))
  const varies = [...new Set(properties.flatMap(({ property }) => property ?? []))]
  const addresses = variantAddresses(
    product.variants,
    product.options.map((option) => option.code),
  )
  const values = (variant: VariantModel) => {
    const known: Record<string, string> = {}
    const other: Record<string, unknown>[] = []
    for (const { option, property } of properties) {
      const name = option.values.find((v) => v.code === variant.options[option.code])?.name
      if (!name) continue
      if (property && !known[property]) known[property] = name
      else other.push({ "@type": "PropertyValue", name: option.name, value: name })
    }
    return { ...known, ...(other.length > 0 ? { additionalProperty: other } : {}) }
  }
  const variantOf = (variant: VariantModel) => {
    const own = variant.images.length > 0 ? variant.images : product.images
    return {
      "@type": "Product",
      name: `${product.title} - ${variant.label}`,
      sku: variant.sku || undefined,
      gtin: variant.barcode && isGtin(variant.barcode) ? variant.barcode : undefined,
      image: own.length > 0 ? own.map((img) => absoluteUrl(origin, img.src)) : undefined,
      ...values(variant),
      offers: {
        "@type": "Offer",
        price: priceValue(variant.price ?? 0, product.price.currency),
        priceCurrency: product.price.currency,
        availability: `${SCHEMA}/${variant.inStock ? "InStock" : "OutOfStock"}`,
        url: `${canonicalUrl}?${addresses.queryOf(variant)}`,
      },
    }
  }
  return {
    ...shared,
    "@type": "ProductGroup",
    url: canonicalUrl,
    productGroupID: product.id ?? undefined,
    variesBy: varies.length > 0 ? varies.map((property) => `${SCHEMA}/${property}`) : undefined,
    // One without a price has no offer to show.
    hasVariant: product.variants.filter((variant) => variant.price != null).map(variantOf),
  }
}

/** Data of the product page: a group when there is a choice with a price, else a plain product. */
export function productPageJsonLd(input: ProductJsonLdInput): Record<string, unknown> {
  const { variants } = input.product
  const choice = variants.length > 1 && variants.some((variant) => variant.price != null)
  return choice ? productGroupJsonLd(input) : productJsonLd(input)
}
