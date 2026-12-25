import {
  type ContractClient,
  type contract,
  pageCreateInputSchema,
  pageUpdateInputSchema,
} from "@openmers/contract"
import { dateInput, dateMs } from "../../lib/dateInput"
import { filledTranslations, mergeLangs } from "../../lib/languages"

type Client = ContractClient<typeof contract>
export type PageListItem = Awaited<ReturnType<Client["admin"]["pages"]["list"]>>["items"][number]
export type PageDetail = Awaited<ReturnType<Client["admin"]["pages"]["get"]>>
export type PageCreateInput = Parameters<Client["admin"]["pages"]["create"]>[0]
export type PageUpdateInput = Parameters<Client["admin"]["pages"]["update"]>[0]
export type PageStatus = "draft" | "published"

export type PageTranslationValues = {
  lang: string
  title: string
  slug: string
  bodyMd: string
  seoTitle: string
  seoDescription: string
}

export type PageFormValues = {
  translations: PageTranslationValues[]
  status: PageStatus
  /** `YYYY-MM-DD`; empty leaves the stored date (stamped on first publish). */
  publishedAt: string
  robots: string
}

export type PageField = "translations" | "status" | "publishedAt" | "robots"
export type PageErrors = Partial<Record<PageField | "form", string>>

export function emptyPage(languages: readonly string[]): PageFormValues {
  const langs = languages.length > 0 ? languages : ["en"]
  return {
    translations: langs.map((lang) => ({
      lang,
      title: "",
      slug: "",
      bodyMd: "",
      seoTitle: "",
      seoDescription: "",
    })),
    status: "draft",
    publishedAt: "",
    robots: "",
  }
}

export function toPageValues(detail: PageDetail, languages: readonly string[]): PageFormValues {
  const byLang = new Map(detail.translations.map((item) => [item.lang, item]))
  return {
    translations: mergeLangs(detail.translations, languages).map((lang) => {
      const stored = byLang.get(lang)
      return {
        lang,
        title: stored?.title ?? "",
        slug: stored?.slug ?? "",
        bodyMd: stored?.bodyMd ?? "",
        seoTitle: stored?.seoTitle ?? "",
        seoDescription: stored?.seoDescription ?? "",
      }
    }),
    status: detail.status,
    publishedAt: dateInput(detail.publishedAt),
    robots: detail.robots ?? "",
  }
}

const orNull = (value: string) => (value.trim() === "" ? null : value)

function translations(values: PageFormValues, stored: readonly { lang: string }[] = []) {
  return filledTranslations(values.translations, stored).map((item) => ({
    lang: item.lang.trim(),
    title: item.title.trim(),
    // empty: the server writes one from the name
    slug: item.slug.trim(),
    bodyMd: item.bodyMd,
    seoTitle: orNull(item.seoTitle),
    seoDescription: orNull(item.seoDescription),
  }))
}

function collect(issues: { path: PropertyKey[]; message: string }[]): PageErrors {
  const errors: PageErrors = {}
  for (const issue of issues) errors.form ??= issue.message
  return errors
}

/** Mirrors the contract rules; the client and server cannot drift. */
export function buildPageCreate(values: PageFormValues): {
  input: PageCreateInput
  errors: PageErrors
} {
  const input = {
    status: values.status,
    publishedAt: dateMs(values.publishedAt) ?? undefined,
    robots: orNull(values.robots),
    translations: translations(values),
  }
  const result = pageCreateInputSchema.safeParse(input)
  return { input, errors: result.success ? {} : collect(result.error.issues) }
}

export function buildPageUpdate(
  base: PageDetail,
  values: PageFormValues,
): { input: PageUpdateInput; errors: PageErrors } {
  const input = {
    publicId: base.publicId,
    version: base.version,
    translations: translations(values, base.translations),
    patch: {
      status: values.status,
      publishedAt: dateMs(values.publishedAt),
      robots: orNull(values.robots),
    },
  }
  const result = pageUpdateInputSchema.safeParse(input)
  return { input, errors: result.success ? {} : collect(result.error.issues) }
}
