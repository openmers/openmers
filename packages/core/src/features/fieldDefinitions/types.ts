import type { Ctx } from "../../ctx/types"
import { DomainError, registerDomainStatus } from "../../errors"
import { BLOG, CATALOG_LISTINGS, PAGES } from "../cache"

/** Records that can carry custom fields. */
export const FIELD_ENTITIES = [
  "product",
  "variant",
  "collection",
  "customer",
  "order",
  "company",
  "page",
  "post",
] as const
/** A built-in kind of record, or a content type of the shop by its public id. */
export type FieldEntity = (typeof FIELD_ENTITIES)[number] | `cty_${string}`
/** Products and variants save their values with the rest of the record, the others on their own. */
export type RecordFieldEntity = Exclude<(typeof FIELD_ENTITIES)[number], "product" | "variant">

/** Records with a page in the shop, and the cache tag of the ones built when they are opened. */
export const SHOP_ENTITIES: Partial<Record<(typeof FIELD_ENTITIES)[number], string | null>> = {
  product: null,
  variant: null,
  collection: CATALOG_LISTINGS,
  page: PAGES,
  post: BLOG,
}

export const FIELD_TYPES = [
  "text",
  "multiline",
  "richText",
  "integer",
  "decimal",
  "boolean",
  "date",
  "dateTime",
  "url",
  "color",
  "weight",
  "dimension",
  "volume",
  "rating",
  "reference",
] as const
export type FieldType = (typeof FIELD_TYPES)[number]

/** Units a measured value may be given in; it is stored and shown as entered. */
export const FIELD_UNITS = {
  weight: ["g", "kg", "oz", "lb"],
  dimension: ["mm", "cm", "m", "in", "ft"],
  volume: ["ml", "l", "fl oz", "gal"],
} as const

/** Types whose value is written text, so it can differ per language. */
export const TRANSLATED_TYPES: ReadonlySet<FieldType> = new Set(["text", "multiline", "richText"])

/** What a reference can point at, besides an entry of a content type (its `cty_` id). */
export const REFERENCE_TARGETS = ["product", "collection", "page", "post", "file"] as const

/**
 * `min`/`max`: the value of a number, the length of a text. `choices`: the only texts allowed.
 * `to`: what a reference points at; its value is the public id.
 */
export type FieldRules = { min?: number; max?: number; choices?: string[]; to?: string }

export type FieldDefinition = {
  id: string
  entity: FieldEntity
  key: string
  name: string
  description: string | null
  type: FieldType
  list: boolean
  translated: boolean
  rules: FieldRules
  public: boolean
  labels: Record<string, string>
}

export type FieldDefinitionInput = {
  entity: FieldEntity
  name: string
  /** Missing means "make one from the name". */
  key?: string
  type: FieldType
  description?: string | null
  list?: boolean
  translated?: boolean
  rules?: FieldRules
  public?: boolean
  labels?: Record<string, string>
}

/** Type, list, languages and key stay as created: stored values depend on them. */
export type FieldDefinitionPatch = Partial<
  Pick<FieldDefinitionInput, "name" | "description" | "rules" | "public" | "labels">
>

export type FieldErrorCode = "FIELD_INVALID" | "FIELD_CONFLICT" | "FIELD_NOT_FOUND"
const STATUS = { FIELD_INVALID: 400, FIELD_CONFLICT: 409, FIELD_NOT_FOUND: 404 } as const
registerDomainStatus(STATUS)

export class FieldError extends DomainError<FieldErrorCode> {
  constructor(
    readonly code: FieldErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type FieldsCtx = Pick<Ctx, "platform" | "actor" | "now" | "requestId">
