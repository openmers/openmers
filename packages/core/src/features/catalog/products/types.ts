import type { Ctx } from "../../../ctx"
import { DomainError, registerDomainStatus } from "../../../errors"
import type { AuditActor } from "../../audit"

/** Expected catalog errors are returned as typed errors carrying a `code`, not as values. */
export type CatalogErrorCode = "INVALID_INPUT" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT"

const CATALOG_STATUS = {
  INVALID_INPUT: 400,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
} as const satisfies Record<CatalogErrorCode, number>
registerDomainStatus(CATALOG_STATUS)

export class CatalogError extends DomainError<CatalogErrorCode> {
  constructor(
    readonly code: CatalogErrorCode,
    message: string,
  ) {
    super(message, CATALOG_STATUS[code])
  }
}

/** A facet value link by external codes; the internal ids stay behind the write boundary. */
export type FacetValueInput = { facetCode: string; code: string }

export type ProductTranslationInput = {
  lang: string
  name: string
  /** Missing/empty means "keep the stored slug or generate one from the name". */
  slug?: string
  description?: string | null
  seoTitle?: string | null
  seoDescription?: string | null
}

/**
 * Options and option values belong to the product (`product_options.product_id`). `name` is written the same
 * for all product languages: no separate translation input for option names in v1 (deviation).
 */
export type ProductOptionInput = {
  code: string
  name: string
  position?: number
  values: Array<{ code: string; name: string; position?: number }>
}

/** What one piece contains and the amount its unit price is given for, e.g. 750 ml per 1 l. */
export type UnitMeasure = { quantity: number; unit: string; perQuantity: number; perUnit: string }

/** The sold unit; price and stock are out of scope for these endpoints (the variant is born without price/stock). */
export type ProductVariantInput = {
  /** Missing/empty means "generate one from the product's slug and the option values". */
  sku?: string
  /** `tax_categories.code`; the internal id is never exposed, the code is resolved via a subquery. */
  taxCategoryCode: string
  barcode?: string | null
  weight?: number | null
  length?: number | null
  width?: number | null
  height?: number | null
  trackInventory?: boolean
  allowBackorder?: boolean
  backorderFloor?: number | null
  minOrderQty?: number | null
  orderMultiple?: number | null
  fulfillmentType?: "physical" | "digital"
  /** Sold as a gift card: digital, without stock; one code per piece on the paid order. */
  giftCard?: boolean
  leadTimeDays?: number | null
  /** What one piece costs the shop, in minor units of the channel's default currency. */
  cost?: number | null
  originCountry?: string | null
  hsCode?: string | null
  unitMeasure?: UnitMeasure | null
  /** Values of the shop's own fields, by key; given = replace the whole set. */
  customFields?: Record<string, unknown> | null
  /** Option **codes**; the combination must be complete and not repeated (02-katalog §1). */
  optionValues?: Array<{ option: string; value: string }>
  /** Omitted = unchanged, given = replace the whole set, `[]` clears. */
  facetValues?: FacetValueInput[]
}

/** Write fields; `patch` semantics for translations and variants (fields not given stay unchanged). */
export type ProductStatus = "draft" | "active" | "archived"

export type ProductPatch = {
  /** Only `active` products reach the read model (shop); create defaults to `draft`. */
  status?: ProductStatus
  /** When a draft goes live by itself; any other status clears it. */
  publishAt?: number | null
  robots?: string | null
  vendor?: string | null
  productType?: string | null
  googleCategory?: string | null
  tags?: string[] | null
  personalization?: Record<string, unknown> | null
  withdrawalExemptKind?: string | null
  customFields?: Record<string, unknown> | null
  metadata?: Record<string, unknown> | null
  privateMetadata?: Record<string, unknown> | null
}

export type CreateProductInput = ProductPatch & {
  /** If not given, an id with the `prod_` prefix is generated and retried on collision (item 6.6). */
  publicId?: string
  translations: ProductTranslationInput[]
  options?: ProductOptionInput[]
  variants: ProductVariantInput[]
  /** Product-level facet values; omitted/`[]` mean none on create. */
  facetValues?: FacetValueInput[]
}

export type UpdateProductInput = {
  publicId: string
  /** The version the client saw; a concurrent write returns a `CONFLICT`. */
  version: number
  translations?: ProductTranslationInput[]
  /** Omitted = unchanged, given = replace the whole set, `[]` clears. */
  facetValues?: FacetValueInput[]
  patch: ProductPatch
}

/** `optionValues` given = replace the whole combination; it is validated against the product. */
export type VariantPatch = Partial<Omit<ProductVariantInput, "sku" | "taxCategoryCode">> & {
  sku?: string
  taxCategoryCode?: string
}

export type UpdateVariantInput = {
  publicId: string
  productPublicId: string
  version: number
  patch: VariantPatch
}

export type AddVariantInput = { productPublicId: string; variant: ProductVariantInput }

/** The part of `Ctx` catalog writes need; the audit actor is derived from it. */
export type CatalogCtx = Pick<Ctx, "platform" | "channel" | "actor" | "now" | "requestId" | "lang">

/** `audit_log` actor types; anonymous/customer cannot write the catalog, recorded as system. */
export function auditActorOf(ctx: CatalogCtx): AuditActor {
  const { actor } = ctx
  if (actor.type === "admin" || actor.type === "app" || actor.type === "apiKey") {
    return { type: actor.type, id: actor.id }
  }
  return { type: "system" }
}
