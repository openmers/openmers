import type { FieldType, Measure } from "@openmers/contract/fieldKinds"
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

export type { FieldType }

/** Types whose value is written text, so it can differ per language. */
export const TRANSLATED_TYPES: ReadonlySet<FieldType> = new Set(["text", "multiline", "richText"])

/**
 * `min`/`max`: the value of a number, the length of a text, a date in epoch milliseconds. `choices`: the only texts allowed.
 * `to`: what a reference points at; its value is the public id.
 */
export type FieldRules = {
  min?: number
  max?: number
  choices?: string[]
  to?: string
  /** What a `measurement` measures. */
  measure?: Measure
  /** The only files a file field takes. */
  files?: "image" | "video"
  /** A regular expression the whole text has to match. */
  pattern?: string
  /** Most decimals of a `decimal`. */
  precision?: number
  /** The only sites a web address may lead to. */
  domains?: string[]
  /** How many entries a list has to have, and may have. */
  fewest?: number
  most?: number
  /** The product list can be narrowed down by it. */
  filter?: boolean
  /** Automatic collections can use it. */
  condition?: boolean
  /** Product types or Google categories it is for; missing means every product. */
  categories?: string[]
}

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
