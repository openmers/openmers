import type { CatalogSort } from "@openmers/db"
import type { Ctx } from "../../../ctx"
import { DomainError, registerDomainStatus } from "../../../errors"
import type { AuditActor } from "../../audit"
import type { CollectionFilterOp } from "./resolveFilters"
import type { CollectionRule } from "./rules"

/** Expected collection admin errors are typed, not values. */
export type CollectionErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "CONFLICT"

const COLLECTION_STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
} as const satisfies Record<CollectionErrorCode, number>
registerDomainStatus(COLLECTION_STATUS)

export class CollectionError extends DomainError<CollectionErrorCode> {
  constructor(
    readonly code: CollectionErrorCode,
    message: string,
  ) {
    super(message, COLLECTION_STATUS[code])
  }
}

/** One language row; a missing slug is generated and a given one is normalized. */
export type CollectionTranslationInput = {
  lang: string
  name: string
  slug?: string
  description?: string | null
  seoTitle?: string | null
  seoDescription?: string | null
}

export type CollectionTranslation = {
  lang: string
  name: string
  slug: string
  description: string | null
  seoTitle: string | null
  seoDescription: string | null
}

/** One filter-bearing ancestor in the inheritance chain, nearest first. */
export type CollectionInheritedFilters = {
  publicId: string
  name: string
  filters: CollectionFilterOp[]
}

export type CollectionPatch = {
  robots?: string | null
  inheritFilters?: boolean
  /** Library image `public_id`; `null` removes it. */
  imageMediaId?: string | null
  defaultSort?: CatalogSort
}

export type CreateCollectionInput = {
  publicId?: string
  parentId?: string | null
  position?: number
  translations: readonly CollectionTranslationInput[]
  robots?: string | null
  inheritFilters?: boolean
  /** Library image `public_id`; `null` removes it. */
  imageMediaId?: string | null
  defaultSort?: CatalogSort
  /** Raw filter operations are not accepted; a non-empty list is rejected (use `rule`). */
  filters?: readonly unknown[]
  /** Facet value rule; the collection's members then follow it. Missing or `null` = manual. */
  rule?: CollectionRule | null
}

export type UpdateCollectionInput = {
  publicId: string
  version: number
  translations?: readonly CollectionTranslationInput[]
  patch: CollectionPatch
  filters?: readonly unknown[]
  /** `undefined` keeps the mode, `null` turns a rule collection manual (members are kept). */
  rule?: CollectionRule | null
}

export type MoveCollectionInput = {
  publicId: string
  parentId: string | null
  position: number
}

export type SetCollectionChannelsInput = {
  publicId: string
  /** Channel `public_id`s; an empty list means the collection is visible nowhere. */
  channelIds: readonly string[]
}

export type SetCollectionProductsInput = {
  publicId: string
  productPublicIds: readonly string[]
}

export type CollectionDetail = {
  publicId: string
  version: number
  parentId: string | null
  position: number
  inheritFilters: boolean
  inheritedFilters: CollectionInheritedFilters[]
  /** `null` for a manual collection. */
  rule: Required<CollectionRule> | null
  robots: string | null
  imageMediaId: string | null
  imageUrl: string | null
  defaultSort: CatalogSort
  translations: CollectionTranslation[]
  channelIds: string[]
  productPublicIds: string[]
  createdAt: number
  updatedAt: number
}

export type CollectionListItem = {
  publicId: string
  version: number
  parentId: string | null
  position: number
  name: string
  slug: string
  productCount: number
  createdAt: number
  updatedAt: number
}

/** The part of `Ctx` collection writes need; the audit actor is derived from it. */
export type CollectionAdminCtx = Pick<
  Ctx,
  "platform" | "channel" | "actor" | "now" | "requestId" | "lang"
>

/** `audit_log` actor types; anonymous/customer cannot write collections, recorded as system. */
export function auditActorOf(ctx: CollectionAdminCtx): AuditActor {
  const { actor } = ctx
  if (actor.type === "admin" || actor.type === "app" || actor.type === "apiKey") {
    return { type: actor.type, id: actor.id }
  }
  return { type: "system" }
}
