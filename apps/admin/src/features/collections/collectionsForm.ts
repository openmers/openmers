import {
  type ContractClient,
  collectionCreateInputSchema,
  collectionUpdateInputSchema,
  type contract,
} from "@openmers/contract"
import type { FacetValueRef } from "../facets/facetsForm"

type Client = ContractClient<typeof contract>
export type CollectionListItem = Awaited<
  ReturnType<Client["admin"]["collections"]["list"]>
>["items"][number]
export type CollectionDetail = Awaited<ReturnType<Client["admin"]["collections"]["get"]>>
export type CollectionCreateInput = Parameters<Client["admin"]["collections"]["create"]>[0]
export type CollectionUpdateInput = Parameters<Client["admin"]["collections"]["update"]>[0]

export type CollectionTranslationValues = {
  lang: string
  name: string
  slug: string
  description: string
  seoTitle: string
  seoDescription: string
}

export type CollectionFormValues = {
  translations: CollectionTranslationValues[]
  parentId: string
  position: string
  inheritFilters: boolean
}

export type InheritedFilterGroup = CollectionDetail["inheritedFilters"][number]
export type CollectionFilterOp = InheritedFilterGroup["filters"][number]

export type CollectionField = "translations" | "parentId" | "position"
export type CollectionErrors = Partial<Record<CollectionField | "form", string>>

export type CollectionRuleMode = "manual" | "all" | "any"
export type CollectionRuleSelection = { mode: CollectionRuleMode; values: FacetValueRef[] }
export type CollectionRuleDetail = NonNullable<CollectionDetail["rule"]>

/** Controlled membership state seeded from a stored rule. */
export function ruleSelection(rule: CollectionDetail["rule"]): CollectionRuleSelection {
  return { mode: rule?.match ?? "manual", values: [...(rule?.values ?? [])] }
}

/** `null` when manual; otherwise a rule the create/update input accepts. */
export function ruleFromSelection(selection: CollectionRuleSelection): CollectionRuleDetail | null {
  return selection.mode === "manual" ? null : { match: selection.mode, values: selection.values }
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

export function emptyCollection(languages: readonly string[]): CollectionFormValues {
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
    parentId: "",
    position: "",
    inheritFilters: true,
  }
}

export function toCollectionValues(
  detail: CollectionDetail,
  languages: readonly string[],
): CollectionFormValues {
  const byLang = new Map(detail.translations.map((item) => [item.lang, item]))
  return {
    translations: mergeLangs(detail.translations, languages).map((lang) => {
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
    parentId: detail.parentId ?? "",
    position: String(detail.position),
    inheritFilters: detail.inheritFilters,
  }
}

const orNull = (value: string) => (value.trim() === "" ? null : value)

/** An untouched, never stored language is left out so it cannot fail the required-title rule. */
function translations(values: CollectionFormValues, stored: readonly { lang: string }[] = []) {
  const kept = new Set(stored.map((item) => item.lang))
  const blank = ({ lang: _, ...fields }: CollectionFormValues["translations"][number]) =>
    Object.values(fields).every((value) => value.trim() === "")
  return values.translations
    .filter((item) => kept.has(item.lang) || !blank(item))
    .map((item) => ({
      lang: item.lang.trim(),
      name: item.name.trim(),
      slug: item.slug.trim() === "" ? undefined : item.slug.trim(),
      description: orNull(item.description),
      seoTitle: orNull(item.seoTitle),
      seoDescription: orNull(item.seoDescription),
    }))
}

function parsePosition(raw: string): { value?: number; error?: string } {
  const trimmed = raw.trim()
  if (trimmed === "") return {}
  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed) || parsed < 0) {
    return { error: "Use a whole number 0 or greater" }
  }
  return { value: parsed }
}

function collect(issues: { path: PropertyKey[]; message: string }[]): CollectionErrors {
  const errors: CollectionErrors = {}
  for (const issue of issues) errors.form ??= issue.message
  return errors
}

/** Mirrors the contract rules; the client and server cannot drift. */
export function buildCollectionCreate(
  values: CollectionFormValues,
  rule: CollectionRuleSelection = { mode: "manual", values: [] },
): {
  input: CollectionCreateInput
  errors: CollectionErrors
} {
  const position = parsePosition(values.position)
  const input = {
    parentId: values.parentId === "" ? null : values.parentId,
    position: position.value,
    inheritFilters: values.inheritFilters,
    translations: translations(values),
    rule: ruleFromSelection(rule),
  }
  const result = collectionCreateInputSchema.safeParse(input)
  const errors = result.success ? {} : collect(result.error.issues)
  if (position.error) errors.position = position.error
  return { input, errors }
}

export function buildCollectionUpdate(
  base: CollectionDetail,
  values: CollectionFormValues,
): { input: CollectionUpdateInput; errors: CollectionErrors } {
  const position = parsePosition(values.position)
  const input = {
    publicId: base.publicId,
    version: base.version,
    translations: translations(values, base.translations),
    patch:
      values.inheritFilters === base.inheritFilters
        ? {}
        : { inheritFilters: values.inheritFilters },
  }
  const result = collectionUpdateInputSchema.safeParse(input)
  const errors = result.success ? {} : collect(result.error.issues)
  if (position.error) errors.position = position.error
  return { input, errors }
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

function formatFilterArg(value: unknown): string {
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return JSON.stringify(value) ?? String(value)
}

/** Human-readable label for one stored filter operation, e.g. `inStock` becomes `In stock`. */
export function filterLabel(op: CollectionFilterOp): string {
  const words = op.code
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
  const normalized = words.toLowerCase()
  const label =
    normalized === "" ? op.code : normalized.charAt(0).toUpperCase() + normalized.slice(1)
  const args = Object.entries(op.args)
  if (args.length === 0) return label
  return `${label} (${args.map(([key, value]) => `${key}: ${formatFilterArg(value)}`).join(", ")})`
}

/** Parent chain with display names and readable filter labels, nearest parent first. */
export function inheritedFilterGroups(groups: readonly InheritedFilterGroup[]): {
  parentId: string
  parentName: string
  labels: string[]
}[] {
  return groups.map((group) => ({
    parentId: group.publicId,
    parentName: group.name || group.publicId,
    labels: group.filters.map(filterLabel),
  }))
}
