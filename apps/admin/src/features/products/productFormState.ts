import {
  type ContractClient,
  type contract,
  productCreateInputSchema,
  productUpdateInputSchema,
} from "@openmers/contract"
import { type FacetValueRef, sameFacetValues } from "../facets/facetsForm"
import {
  type PersonalizationValues,
  personalizationChanged,
  toPersonalizationPatch,
} from "./personalizationForm"

type Client = ContractClient<typeof contract>
export type ProductDetail = Awaited<ReturnType<Client["admin"]["products"]["get"]>>
export type CreateInput = Parameters<Client["admin"]["products"]["create"]>[0]
export type UpdateInput = Parameters<Client["admin"]["products"]["update"]>[0]
export type ProductStatus = ProductDetail["status"]

export const statusLabel: Record<ProductStatus, string> = {
  draft: "Draft",
  active: "Active",
  archived: "Archived",
}
export const statusColor = { draft: "grey", active: "green", archived: "orange" } as const

export type ProductTranslationValues = {
  lang: string
  name: string
  slug: string
  description: string
  seoTitle: string
  seoDescription: string
}

export type ProductFormValues = {
  translations: ProductTranslationValues[]
  robots: string
  status: ProductStatus
  /** Create only: the first variant (a product needs at least one). */
  sku: string
  taxCategoryCode: string
  /** Create only: written after the product exists (`priceStock.ts`); blank = set later. */
  price: string
  quantity: string
}
export type ProductField = keyof ProductFormValues
export type FieldErrors = Partial<Record<ProductField | "form" | "personalization", string>>

export function emptyProduct(languages: readonly string[]): ProductFormValues {
  const langs = languages.length > 0 ? languages : ["en"]
  return {
    translations: langs.map((lang) => ({
      lang,
      name: "",
      slug: "",
      description: "",
      seoTitle: "",
      seoDescription: "",
    })),
    robots: "",
    status: "draft",
    sku: "",
    taxCategoryCode: "standard",
    price: "",
    quantity: "",
  }
}

/** A stored set plus every offered language, existing languages first and never dropped. */
export function mergeLangs(
  existing: readonly { lang: string }[],
  languages: readonly string[],
): string[] {
  const seen = new Set<string>()
  const merged: string[] = []
  for (const lang of [...existing.map((item) => item.lang), ...languages]) {
    const value = lang.trim()
    if (value === "" || seen.has(value)) continue
    seen.add(value)
    merged.push(value)
  }
  return merged
}

export function toValues(
  product: ProductDetail,
  languages: readonly string[] = [],
): ProductFormValues {
  const byLang = new Map(product.translations.map((item) => [item.lang, item]))
  return {
    translations: mergeLangs(product.translations, languages).map((lang) => {
      const stored = byLang.get(lang)
      return {
        lang,
        name: stored?.name ?? "",
        slug: stored?.slug ?? "",
        description: stored?.description ?? "",
        seoTitle: stored?.seoTitle ?? "",
        seoDescription: stored?.seoDescription ?? "",
      }
    }),
    robots: product.robots ?? "",
    status: product.status,
    sku: "",
    taxCategoryCode: "standard",
    price: "",
    quantity: "",
  }
}

const orNull = (value: string) => (value.trim() === "" ? null : value)

function translations(values: ProductFormValues) {
  return values.translations.map((item) => ({
    lang: item.lang.trim(),
    name: item.name.trim(),
    slug: item.slug.trim() === "" ? undefined : item.slug.trim(),
    description: orNull(item.description),
    seoTitle: orNull(item.seoTitle),
    seoDescription: orNull(item.seoDescription),
  }))
}

/** `facetValues` is sent only when the product-level selection differs from the loaded product. */
export function toUpdateInput(
  base: ProductDetail,
  values: ProductFormValues,
  facetValues?: FacetValueRef[],
  personalization?: PersonalizationValues,
): UpdateInput {
  const input: UpdateInput = {
    publicId: base.publicId,
    version: base.version,
    translations: translations(values),
    patch: { robots: orNull(values.robots), status: values.status },
  }
  if (facetValues && !sameFacetValues(facetValues, base.facetValues)) {
    input.facetValues = facetValues
  }
  if (personalization && personalizationChanged(personalization, base.personalization)) {
    input.patch.personalization = toPersonalizationPatch(
      personalization,
      base.personalization,
      values.translations[0]?.lang ?? "en",
    )
  }
  return input
}

export function toCreateInput(values: ProductFormValues): CreateInput {
  return {
    translations: translations(values),
    variants: [{ sku: values.sku, taxCategoryCode: values.taxCategoryCode }],
    robots: orNull(values.robots),
    status: values.status,
  }
}

const fieldNames = new Set<string>(["translations", "robots", "status", "sku", "taxCategoryCode"])

/** Zod issues → one message per form field; translation issues land on `translations`. */
function collect(issues: { path: PropertyKey[]; message: string }[]): FieldErrors {
  const errors: FieldErrors = {}
  for (const issue of issues) {
    const first = issue.path[0]
    const last = issue.path.at(-1)
    const key =
      first === "translations"
        ? "translations"
        : typeof last === "string" && fieldNames.has(last)
          ? (last as ProductField)
          : "form"
    errors[key] ??= issue.message
  }
  return errors
}

/** Validates with the contract's own input schema, so client and server rules cannot drift. */
export function validate(
  input: CreateInput | UpdateInput,
  mode: "create" | "edit",
  personalizationMessage?: string | null,
): FieldErrors {
  const schema = mode === "create" ? productCreateInputSchema : productUpdateInputSchema
  const result = schema.safeParse(input)
  const errors = result.success ? {} : collect(result.error.issues)
  if (personalizationMessage) errors.personalization = personalizationMessage
  return errors
}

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

/** Unique channel languages exposed by `admin.channels.list` (each channel's default language). */
export function channelLanguages(
  channels: readonly { defaultLang: string }[] | undefined,
): string[] {
  if (!channels) return []
  const seen = new Set<string>()
  for (const channel of channels) {
    const lang = channel.defaultLang.trim()
    if (lang !== "") seen.add(lang)
  }
  return [...seen]
}
