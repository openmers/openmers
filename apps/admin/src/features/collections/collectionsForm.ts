import {
  type ContractClient,
  collectionCreateInputSchema,
  collectionUpdateInputSchema,
  type contract,
} from "@openmers/contract"
import { filledTranslations, mergeLangs } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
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
  /** Library image `public_id`, or empty for none. */
  imageMediaId: string
  defaultSort: CollectionDetail["defaultSort"]
}

export type InheritedFilterGroup = CollectionDetail["inheritedFilters"][number]
export type CollectionFilterOp = InheritedFilterGroup["filters"][number]

export type CollectionField = "translations" | "parentId" | "position"
export type CollectionErrors = Partial<Record<CollectionField | "form", string>>

export type CollectionRuleMode = "manual" | "all" | "any"
export type RuleCondition = NonNullable<CollectionDetail["rule"]>["conditions"][number]
export type CollectionRuleSelection = {
  mode: CollectionRuleMode
  values: FacetValueRef[]
  conditions: RuleCondition[]
}
export type CollectionRuleDetail = NonNullable<CollectionDetail["rule"]>

/** Controlled membership state seeded from a stored rule. */
export function ruleSelection(rule: CollectionDetail["rule"]): CollectionRuleSelection {
  return {
    mode: rule?.match ?? "manual",
    values: [...(rule?.values ?? [])],
    conditions: rule?.conditions ?? [],
  }
}

/** `null` when manual; otherwise a rule the create/update input accepts. */
export function ruleFromSelection(selection: CollectionRuleSelection): CollectionRuleDetail | null {
  const { mode, values, conditions } = selection
  return mode === "manual" ? null : { match: mode, values, conditions }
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
    imageMediaId: "",
    defaultSort: "default",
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
    imageMediaId: detail.imageMediaId ?? "",
    defaultSort: detail.defaultSort,
  }
}

const orNull = (value: string) => (value.trim() === "" ? null : value)

function translations(values: CollectionFormValues, stored: readonly { lang: string }[] = []) {
  return filledTranslations(values.translations, stored).map((item) => ({
    lang: item.lang.trim(),
    name: item.name.trim(),
    // empty: the server writes one from the name
    slug: item.slug.trim(),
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
    return { error: m.use_a_whole_number_0_or_greater() }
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
  rule: CollectionRuleSelection = { mode: "manual", values: [], conditions: [] },
): {
  input: CollectionCreateInput
  errors: CollectionErrors
} {
  const position = parsePosition(values.position)
  const input = {
    parentId: values.parentId === "" ? null : values.parentId,
    position: position.value,
    inheritFilters: values.inheritFilters,
    imageMediaId: values.imageMediaId || null,
    defaultSort: values.defaultSort,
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
    patch: {
      ...(values.inheritFilters === base.inheritFilters
        ? {}
        : { inheritFilters: values.inheritFilters }),
      ...(values.imageMediaId === (base.imageMediaId ?? "")
        ? {}
        : { imageMediaId: values.imageMediaId || null }),
      ...(values.defaultSort === base.defaultSort ? {} : { defaultSort: values.defaultSort }),
    },
  }
  const result = collectionUpdateInputSchema.safeParse(input)
  const errors = result.success ? {} : collect(result.error.issues)
  if (position.error) errors.position = position.error
  return { input, errors }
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
