import { z } from "zod"
import { m } from "../paraglide/messages.js"
import { formatPrice } from "./money"
import { buildPath } from "./routes"

/** A field as the shop's API answers it. */
export type ShownField = {
  key: string
  name: string
  type: string
  value?: unknown
  outOf?: number
}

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
  | { kind: "image" | "video" | "file"; name: string; url: string }
  | { kind: "entry"; name: string; fields: CustomFieldModel[] }

export const shownFieldsSchema = z
  .array(
    z.object({
      key: z.string(),
      name: z.string(),
      type: z.string(),
      value: z.unknown(),
      outOf: z.number().optional(),
    }),
  )
  .catch([])

const KINDS: Record<string, CustomFieldModel["kind"]> = {
  richText: "html",
  url: "link",
  email: "link",
  color: "color",
  reference: "records",
  link: "records",
}

function textOf(
  { type, outOf = 5 }: ShownField,
  value: unknown,
  { lang, timeZone }: FieldContext,
): string {
  const number = (amount: unknown) =>
    new Intl.NumberFormat(lang, { maximumFractionDigits: 6 }).format(Number(amount))
  switch (type) {
    case "boolean":
      return value ? m.yes() : m.no()
    case "integer":
    case "decimal":
      return number(value)
    case "rating":
      return `${number(value)} / ${outOf}`
    case "weight":
    case "dimension":
    case "volume":
    case "measurement": {
      const { value: amount, unit } = value as { value: number; unit: string }
      return `${number(amount)} ${unit}`
    }
    case "money": {
      const { amount, currency } = value as { amount: number; currency: string }
      return formatPrice(amount, currency, lang)
    }
    case "language":
      return new Intl.DisplayNames([lang], { type: "language" }).of(String(value)) ?? String(value)
    case "email":
      return `mailto:${value}`
    case "json":
      return JSON.stringify(value, null, 2)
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
  z.object({
    kind: z.literal("variant"),
    name: z.string(),
    slug: z.string(),
    sku: z.string(),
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
    const kind = (["image", "video"] as const).find((type) => data.mime.startsWith(`${type}/`))
    return [{ kind: kind ?? "file", name, url: data.url }]
  }
  const section = data.kind === "variant" ? "products" : SECTIONS[data.kind]
  const href = buildPath({ lang: context.lang, section, slug: data.slug }, context.defaultLang)
  return [{ kind: "link", name, href }]
}

/** A link with words of its own is shown like a record that leads somewhere. */
function toLink(raw: unknown): RecordModel[] {
  const { data } = z.object({ text: z.string().catch(""), url: z.string() }).safeParse(raw)
  return data ? [{ kind: "link", name: data.text || data.url, href: data.url }] : []
}

/** `fields` of a shop answer → what the page shows; an older answer without them is an empty list. */
export function toCustomFields(raw: unknown, context: FieldContext): CustomFieldModel[] {
  return shownFieldsSchema.parse(raw).map((field) => {
    const { key, name, type, value } = field
    const list = Array.isArray(value) ? value : [value]
    const kind = KINDS[type] ?? "text"
    return {
      key,
      name,
      kind,
      values: kind === "records" ? [] : list.map((one) => textOf(field, one, context)),
      records:
        kind === "records"
          ? list.flatMap((one) => (type === "link" ? toLink(one) : toRecord(one, context)))
          : [],
    }
  })
}
