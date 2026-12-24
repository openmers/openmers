import { z } from "zod"
import { m } from "../paraglide/messages.js"
import { buildPath } from "./routes"

/** A field as the shop's API answers it. */
export type ShownField = { key: string; name: string; type: string; value?: unknown }

/** One of the shop's own fields, ready to show. `html` was cleaned when it was written. */
export type CustomFieldModel = {
  key: string
  name: string
  kind: "text" | "html" | "link" | "color" | "records"
  values: string[]
  /** Records the field points at. */
  records: RecordModel[]
}

/** A record shown inside a page: a link to its own page, a file, or the fields of a content entry. */
export type RecordModel =
  | { kind: "link"; name: string; href: string }
  | { kind: "image" | "file"; name: string; url: string }
  | { kind: "entry"; name: string; fields: CustomFieldModel[] }

export const shownFieldsSchema = z
  .array(z.object({ key: z.string(), name: z.string(), type: z.string(), value: z.unknown() }))
  .catch([])

const KINDS: Record<string, CustomFieldModel["kind"]> = {
  richText: "html",
  url: "link",
  color: "color",
  reference: "records",
}

function textOf(type: string, value: unknown, lang: string, timeZone?: string): string {
  const number = (amount: unknown) =>
    new Intl.NumberFormat(lang, { maximumFractionDigits: 6 }).format(Number(amount))
  switch (type) {
    case "boolean":
      return value ? m.yes() : m.no()
    case "integer":
    case "decimal":
      return number(value)
    case "rating":
      return `${number(value)} / 5`
    case "weight":
    case "dimension":
    case "volume": {
      const { value: amount, unit } = value as { value: number; unit: string }
      return `${number(amount)} ${unit}`
    }
    case "date":
      return new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(
        new Date(`${value}T00:00:00Z`),
      )
    case "dateTime":
      return new Intl.DateTimeFormat(lang, {
        dateStyle: "long",
        timeStyle: "short",
        timeZone,
      }).format(new Date(Number(value)))
    default:
      return String(value)
  }
}

const SECTIONS = {
  product: "products",
  collection: "collections",
  page: "pages",
  post: "blog",
} as const

const recordSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.enum(["product", "collection", "page", "post"]),
    name: z.string(),
    slug: z.string(),
  }),
  z.object({ kind: z.literal("file"), name: z.string(), url: z.string(), mime: z.string() }),
  z.object({ kind: z.literal("entry"), name: z.string(), fields: z.unknown() }),
])

export type FieldContext = { lang: string; defaultLang: string; timeZone?: string }

function toRecord(raw: unknown, context: FieldContext): RecordModel[] {
  const { data } = recordSchema.safeParse(raw)
  if (!data) return []
  const { name } = data
  if (data.kind === "entry") {
    return [{ kind: "entry", name, fields: toCustomFields(data.fields, context) }]
  }
  if (data.kind === "file") {
    return [{ kind: data.mime.startsWith("image/") ? "image" : "file", name, url: data.url }]
  }
  const href = buildPath(
    { lang: context.lang, section: SECTIONS[data.kind], slug: data.slug },
    context.defaultLang,
  )
  return [{ kind: "link", name, href }]
}

/** `fields` of a shop answer → what the page shows; an older answer without them is an empty list. */
export function toCustomFields(raw: unknown, context: FieldContext): CustomFieldModel[] {
  return shownFieldsSchema.parse(raw).map(({ key, name, type, value }) => {
    const list = Array.isArray(value) ? value : [value]
    const kind = KINDS[type] ?? "text"
    return {
      key,
      name,
      kind,
      values:
        kind === "records"
          ? []
          : list.map((one) => textOf(type, one, context.lang, context.timeZone)),
      records: kind === "records" ? list.flatMap((one) => toRecord(one, context)) : [],
    }
  })
}
