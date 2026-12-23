import type { ProductField, ProductFormValues, ProductTranslationValues } from "./productFormState"

export type ConflictRow = { key: string; label: string; mine: string; server: string }

const PRODUCT_FIELD_LABELS: Partial<Record<ProductField, string>> = {
  robots: "Robots",
  status: "Status",
  sku: "SKU",
  taxCategoryCode: "Tax category",
}

const TRANSLATION_LABELS: Record<keyof ProductTranslationValues, string> = {
  lang: "Language",
  name: "Title",
  slug: "Handle",
  description: "Description",
  seoTitle: "SEO title",
  seoDescription: "SEO description",
}

/** Fields whose server value differs from the user's, for the version-conflict view. */
export function diffFields(mine: ProductFormValues, server: ProductFormValues): ConflictRow[] {
  const rows: ConflictRow[] = []
  for (const [field, label] of Object.entries(PRODUCT_FIELD_LABELS) as [ProductField, string][]) {
    if (mine[field] !== server[field]) {
      rows.push({ key: field, label, mine: String(mine[field]), server: String(server[field]) })
    }
  }
  for (const item of mine.translations) {
    const other = server.translations.find((entry) => entry.lang === item.lang)
    for (const field of Object.keys(TRANSLATION_LABELS) as (keyof ProductTranslationValues)[]) {
      if (item[field] !== (other?.[field] ?? "")) {
        rows.push({
          key: `${field}-${item.lang}`,
          label: `${TRANSLATION_LABELS[field]} (${item.lang})`,
          mine: item[field],
          server: other?.[field] ?? "",
        })
      }
    }
  }
  return rows
}
