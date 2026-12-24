import type { ContractClient, contract } from "@openmers/contract"
import { filledTranslations, mergeLangs } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"

type Client = ContractClient<typeof contract>
export type FacetListItem = Awaited<ReturnType<Client["admin"]["facets"]["list"]>>["items"][number]
export type FacetDetail = Awaited<ReturnType<Client["admin"]["facets"]["get"]>>
export type FacetValueDetail = FacetDetail["values"][number]
export type FacetCreateInput = Parameters<Client["admin"]["facets"]["create"]>[0]
export type FacetUpdateInput = Parameters<Client["admin"]["facets"]["update"]>[0]
export type FacetValueCreateInput = Parameters<Client["admin"]["facets"]["values"]["create"]>[0]
export type FacetValueUpdateInput = Parameters<Client["admin"]["facets"]["values"]["update"]>[0]

export type FacetTranslation = { lang: string; name: string }

export type FacetFormValues = {
  code: string
  private: boolean
  translations: FacetTranslation[]
}

export type FacetValueFormValues = {
  code: string
  translations: FacetTranslation[]
}

export type FacetField = "code" | "translations"
export type FacetErrors = Partial<Record<FacetField | "form", string>>

export function emptyFacet(languages: readonly string[]): FacetFormValues {
  return {
    code: "",
    private: false,
    translations: languages.map((lang) => ({ lang, name: "" })),
  }
}

export function emptyFacetValue(languages: readonly string[]): FacetValueFormValues {
  return {
    code: "",
    translations: languages.map((lang) => ({ lang, name: "" })),
  }
}

export function toFacetValues(facet: FacetDetail, languages: readonly string[]): FacetFormValues {
  const names = new Map(facet.translations.map((item) => [item.lang, item.name]))
  const merged = mergeLangs(facet.translations, languages)
  return {
    code: facet.code,
    private: facet.private,
    translations: merged.map((lang) => ({ lang, name: names.get(lang) ?? "" })),
  }
}

export function toFacetValueValues(
  value: FacetValueDetail,
  languages: readonly string[],
): FacetValueFormValues {
  const names = new Map(value.translations.map((item) => [item.lang, item.name]))
  const merged = mergeLangs(value.translations, languages)
  return {
    code: value.code,
    translations: merged.map((lang) => ({ lang, name: names.get(lang) ?? "" })),
  }
}

/** Trimmed translations; an emptied stored name stays so validation can point at the language. */
function translations(
  values: { translations: FacetTranslation[] },
  stored?: readonly FacetTranslation[],
): FacetTranslation[] {
  return filledTranslations(values.translations, stored).map((item) => ({
    lang: item.lang.trim(),
    name: item.name.trim(),
  }))
}

/** Code and translation rules mirrored from the contract; an empty input is never a value. */
function validate(
  code: string,
  items: FacetTranslation[],
  errors: FacetErrors,
): FacetTranslation[] {
  const trimmed = code.trim()
  if (trimmed === "") errors.code = m.code_is_required()
  else if (trimmed.length > 64) errors.code = m.code_must_be_at_most_64_characters()
  if (items.length === 0) {
    errors.translations = m.at_least_one_language_is_required()
    return items
  }
  const missing = items.filter((item) => item.name === "").map((item) => item.lang)
  if (missing.length > 0) {
    errors.translations = m.name_is_required_for({ missing: missing.join(", ") })
  } else if (items.some((item) => item.name.length > 200)) {
    errors.translations = m.names_must_be_at_most_200_characters()
  }
  return items
}

export function buildFacetCreate(values: FacetFormValues): {
  input: FacetCreateInput
  errors: FacetErrors
} {
  const errors: FacetErrors = {}
  const items = validate(values.code, translations(values), errors)
  return {
    input: { code: values.code.trim(), private: values.private, translations: items },
    errors,
  }
}

/** `translations` is a full replacement: every stored language is sent back on every save. */
export function buildFacetUpdate(
  base: FacetDetail,
  values: FacetFormValues,
): { input: FacetUpdateInput; errors: FacetErrors } {
  const errors: FacetErrors = {}
  const items = validate(values.code, translations(values, base.translations), errors)
  return {
    input: {
      code: base.code,
      patch: { code: values.code.trim(), private: values.private, translations: items },
    },
    errors,
  }
}

export function buildFacetValueCreate(
  facetCode: string,
  values: FacetValueFormValues,
): { input: FacetValueCreateInput; errors: FacetErrors } {
  const errors: FacetErrors = {}
  const items = validate(values.code, translations(values), errors)
  return {
    input: { facetCode, code: values.code.trim(), translations: items },
    errors,
  }
}

/** `translations` is a full replacement: every stored language is sent back on every save. */
export function buildFacetValueUpdate(
  facetCode: string,
  base: FacetValueDetail,
  values: FacetValueFormValues,
): { input: FacetValueUpdateInput; errors: FacetErrors } {
  const errors: FacetErrors = {}
  const items = validate(values.code, translations(values, base.translations), errors)
  return {
    input: {
      facetCode,
      code: base.code,
      patch: { code: values.code.trim(), translations: items },
    },
    errors,
  }
}

/** A product-level `(facetCode, code)` reference. */
export type FacetValueRef = { facetCode: string; code: string }

/** Order-insensitive multiset comparison so an untouched set is not re-sent. */
export function sameFacetValues(left: FacetValueRef[], right: FacetValueRef[]): boolean {
  if (left.length !== right.length) return false
  const keys = (items: FacetValueRef[]) =>
    items.map((item) => `${item.facetCode}\u0000${item.code}`).sort()
  const sortedRight = keys(right)
  return keys(left).every((key, index) => key === sortedRight[index])
}
