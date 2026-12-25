import {
  type ContractClient,
  type contract,
  postTagCreateInputSchema,
  postTagUpdateInputSchema,
} from "@openmers/contract"
import { filledTranslations, mergeLangs } from "../../lib/languages"

type Client = ContractClient<typeof contract>
export type PostTagListItem = Awaited<
  ReturnType<Client["admin"]["postTags"]["list"]>
>["items"][number]
export type PostTagDetail = Awaited<ReturnType<Client["admin"]["postTags"]["get"]>>
export type PostTagCreateInput = Parameters<Client["admin"]["postTags"]["create"]>[0]
export type PostTagUpdateInput = Parameters<Client["admin"]["postTags"]["update"]>[0]

export type TagTranslationValues = { lang: string; name: string; slug: string }
export type TagFormValues = { translations: TagTranslationValues[] }
export type TagErrors = Partial<Record<"translations" | "form", string>>

export function emptyTag(languages: readonly string[]): TagFormValues {
  const langs = languages.length > 0 ? languages : ["en"]
  return { translations: langs.map((lang) => ({ lang, name: "", slug: "" })) }
}

export function toTagValues(detail: PostTagDetail, languages: readonly string[]): TagFormValues {
  const byLang = new Map(detail.translations.map((item) => [item.lang, item]))
  return {
    translations: mergeLangs(detail.translations, languages).map((lang) => {
      const stored = byLang.get(lang)
      return { lang, name: stored?.name ?? "", slug: stored?.slug ?? "" }
    }),
  }
}

function translations(values: TagFormValues, stored?: readonly { lang: string }[]) {
  return filledTranslations(values.translations, stored).map((item) => ({
    lang: item.lang.trim(),
    name: item.name.trim(),
    // empty: the server writes one from the name
    slug: item.slug.trim(),
  }))
}

function collect(issues: { message: string }[]): TagErrors {
  const errors: TagErrors = {}
  for (const issue of issues) errors.form ??= issue.message
  return errors
}

export function buildTagCreate(values: TagFormValues): {
  input: PostTagCreateInput
  errors: TagErrors
} {
  const input = { translations: translations(values) }
  const result = postTagCreateInputSchema.safeParse(input)
  return { input, errors: result.success ? {} : collect(result.error.issues) }
}

export function buildTagUpdate(
  base: PostTagDetail,
  values: TagFormValues,
): { input: PostTagUpdateInput; errors: TagErrors } {
  const input = {
    publicId: base.publicId,
    version: base.version,
    translations: translations(values, base.translations),
  }
  const result = postTagUpdateInputSchema.safeParse(input)
  return { input, errors: result.success ? {} : collect(result.error.issues) }
}
