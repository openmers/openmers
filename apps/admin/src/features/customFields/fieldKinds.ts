import { MEASURES, type Measure } from "@openmers/contract/fieldKinds"
import {
  AlignLeft,
  AtSign,
  Banknote,
  Blocks,
  Box,
  Braces,
  Building2,
  Calendar,
  CalendarClock,
  ExternalLink,
  File,
  FileText,
  Fingerprint,
  FlaskConical,
  Gauge,
  Hash,
  Image,
  Inbox,
  Languages,
  Layers,
  LetterText,
  Link,
  List,
  type LucideIcon,
  Newspaper,
  Package,
  Palette,
  Percent,
  Ruler,
  Shuffle,
  Star,
  ToggleLeft,
  Type,
  User,
  Video,
  Weight,
} from "@openmers/ui/icons"
import type { TypeGroup, TypeOption } from "../../components/TypePicker"
import { m } from "../../paraglide/messages.js"
import type { FieldDefinition, FieldRules, FieldType } from "./fieldTypes"
import { measureLabel } from "./measures"

/**
 * What the form calls a type. Most are a `FieldType`; the others are a type with a rule:
 * `choices`, `image`, `video`, the target of a reference or `measurement:<what>`.
 */
export type FieldKind = string

type Kind = { label: string; note?: string; icon: LucideIcon; type: FieldType; rules?: FieldRules }

const to = (label: string, icon: LucideIcon, target: string): Kind => ({
  label,
  icon,
  type: "reference",
  rules: { to: target },
})

const KINDS: Record<string, Kind> = {
  text: { label: m.single_line_text(), icon: Type, type: "text" },
  multiline: { label: m.multi_line_text(), icon: AlignLeft, type: "multiline" },
  richText: { label: m.rich_text(), icon: LetterText, type: "richText" },
  choices: { label: m.choice_list(), note: m.single_line_text(), icon: List, type: "text" },
  email: { label: m.email(), icon: AtSign, type: "email" },
  file: to(m.file(), File, "file"),
  image: {
    label: m.image(),
    note: m.file(),
    icon: Image,
    type: "reference",
    rules: { to: "file", files: "image" },
  },
  video: {
    label: m.video(),
    note: m.file(),
    icon: Video,
    type: "reference",
    rules: { to: "file", files: "video" },
  },
  post: to(m.blog_post(), Newspaper, "post"),
  collection: to(m.collection(), Layers, "collection"),
  company: to(m.company(), Building2, "company"),
  customer: to(m.customer(), User, "customer"),
  order: to(m.order(), Inbox, "order"),
  page: to(m.page(), FileText, "page"),
  product: to(m.product(), Package, "product"),
  variant: to(m.product_variant(), Box, "variant"),
  mixed: to(m.mixed_reference(), Shuffle, "mixed"),
  id: { label: m.unique_id(), icon: Fingerprint, type: "id" },
  money: { label: m.money(), icon: Banknote, type: "money" },
  decimal: { label: m.decimal_number(), icon: Percent, type: "decimal" },
  integer: { label: m.whole_number(), icon: Hash, type: "integer" },
  rating: { label: m.rating(), icon: Star, type: "rating" },
  weight: { label: m.weight(), icon: Weight, type: "weight" },
  volume: { label: m.volume(), icon: FlaskConical, type: "volume" },
  dimension: { label: m.dimension(), icon: Ruler, type: "dimension" },
  link: { label: m.link(), icon: Link, type: "link" },
  url: { label: m.web_address(), icon: ExternalLink, type: "url" },
  date: { label: m.date(), icon: Calendar, type: "date" },
  dateTime: { label: m.date_and_time(), icon: CalendarClock, type: "dateTime" },
  boolean: { label: m.yes_or_no(), icon: ToggleLeft, type: "boolean" },
  color: { label: m.color(), icon: Palette, type: "color" },
  language: { label: m.language(), icon: Languages, type: "language" },
  json: { label: m.json_data(), icon: Braces, type: "json" },
  ...Object.fromEntries(
    Object.keys(MEASURES).map((measure): [string, Kind] => [
      `measurement:${measure}`,
      {
        label: measureLabel[measure as Measure],
        icon: Gauge,
        type: "measurement",
        rules: { measure: measure as Measure },
      },
    ]),
  ),
}

/** These hold one value only. */
export const ONE_ONLY: ReadonlySet<FieldKind> = new Set(["id", "json"])

/** An entry of a content type is not in the list: the shop makes those itself. */
export const kindOf = ({ type, rules }: Pick<FieldDefinition, "type" | "rules">): FieldKind =>
  type === "reference"
    ? (rules.files ?? rules.to ?? "")
    : type === "measurement"
      ? `measurement:${rules.measure}`
      : type === "text" && rules.choices?.length
        ? "choices"
        : type

export const kindParts = (kind: FieldKind): { type: FieldType; rules: FieldRules } => {
  const known = KINDS[kind]
  return known
    ? { type: known.type, rules: known.rules ?? {} }
    : { type: "reference", rules: { to: kind } }
}

export function kindLook(
  kind: FieldKind,
  contentTypes: readonly { id: string; name: string }[] = [],
) {
  const { icon = Blocks, label } = KINDS[kind] ?? {}
  return { icon, label: label ?? contentTypes.find(({ id }) => id === kind)?.name ?? m.content() }
}

const option = (id: FieldKind): TypeOption => {
  const { label, note, icon } = KINDS[id] as Kind
  return { id, label, note, icon }
}

/** Everything a field can be, in the order it is offered. */
export function kindGroups(contentTypes: readonly { id: string; name: string }[]): TypeGroup[] {
  const entries = contentTypes.map(({ id, name }) => ({ id, label: name, icon: Blocks }))
  const content = entries.length > 0 ? [{ label: m.content(), icon: Blocks, inside: entries }] : []
  const measurements = {
    label: m.measurement(),
    icon: Gauge,
    inside: [
      ...["weight", "volume", "dimension"].map(option),
      ...Object.keys(MEASURES)
        .map((measure) => option(`measurement:${measure}`))
        .sort((a, b) => a.label.localeCompare(b.label)),
    ],
  }
  const of = (...ids: string[]) => ids.map(option)
  return [
    {
      title: m.recommended(),
      options: [...of("text", "multiline", "integer", "image"), ...content],
    },
    { title: m.text(), options: of("multiline", "richText", "text", "choices", "email") },
    { title: m.media(), options: of("file", "image", "video") },
    {
      title: m.link_to_a_record(),
      options: [
        ...of("post", "collection", "company", "customer"),
        ...content,
        ...of("order", "page", "product", "variant"),
      ],
    },
    {
      title: m.numbers(),
      options: [...of("id", "money", "decimal", "integer", "rating"), measurements],
    },
    { title: m.link(), options: of("link", "url") },
    { title: m.date_and_time(), options: of("date", "dateTime") },
    { title: m.other(), options: of("boolean", "color", "language") },
    { title: m.advanced(), options: of("json", "mixed") },
  ]
}
