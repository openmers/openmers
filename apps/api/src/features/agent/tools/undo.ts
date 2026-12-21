import type { Invoke } from "./invoke"

type Json = Record<string, unknown>
type Before = { patch: Json; translations?: unknown[] }
type CollectionBefore = Before & { rule?: unknown }

/** Checkpoint undo window: calls older than this are skipped with a clear reason. */
export const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000

/** What is needed to reverse one successful write call (§5); `null` on a record = not undoable. */
export type UndoRecord =
  | { kind: "product.create"; publicId: string; versionAfter: number }
  | { kind: "product.update"; publicId: string; versionAfter: number; before: Before }
  | { kind: "variant.create"; productPublicId: string; publicId: string }
  | {
      kind: "variant.update"
      productPublicId: string
      publicId: string
      versionAfter: number
      before: Json
    }
  | { kind: "promotion.create"; publicId: string; versionAfter: number }
  | { kind: "promotion.update"; publicId: string; versionAfter: number; before: Json }
  | { kind: "paymentMethod.create"; publicId: string; after: Json | null }
  | { kind: "paymentMethod.update"; publicId: string; before: { patch: Json }; after: Json }
  | { kind: "page.create"; publicId: string; versionAfter: number }
  | { kind: "page.update"; publicId: string; versionAfter: number; before: Before }
  | { kind: "post.create"; publicId: string; versionAfter: number }
  | { kind: "post.update"; publicId: string; versionAfter: number; before: Before }
  | { kind: "collection.create"; publicId: string; versionAfter: number }
  | { kind: "collection.update"; publicId: string; versionAfter: number; before: CollectionBefore }

const path = {
  productGet: ["admin", "products", "get"],
  pageGet: ["admin", "pages", "get"],
  postGet: ["admin", "posts", "get"],
  collectionGet: ["admin", "collections", "get"],
  promotionGet: ["admin", "promotions", "get"],
  paymentMethodGet: ["admin", "paymentMethods", "get"],
} as const

type DetailSource = { path: readonly string[]; arg: string; param: string }
const detailSources: Record<string, DetailSource> = {
  products_update: { path: path.productGet, arg: "publicId", param: "publicId" },
  pages_update: { path: path.pageGet, arg: "publicId", param: "publicId" },
  posts_update: { path: path.postGet, arg: "publicId", param: "publicId" },
  collections_update: { path: path.collectionGet, arg: "publicId", param: "publicId" },
  promotions_update: { path: path.promotionGet, arg: "publicId", param: "publicId" },
  payment_methods_update: { path: path.paymentMethodGet, arg: "code", param: "code" },
}

async function readDetail(invoke: Invoke, p: readonly string[], input: Json): Promise<Json | null> {
  try {
    return (await invoke(p, input)) as Json
  } catch {
    return null
  }
}

/**
 * State an update needs before it runs; read through the same `invoke` so a caller without read
 * permission simply gets no undo record instead of a failed write.
 */
export async function readBefore(
  name: string,
  invoke: Invoke,
  input: unknown,
): Promise<Json | null> {
  const args = (input ?? {}) as Json
  if (name === "products_variants_update") {
    return typeof args.productPublicId === "string"
      ? readDetail(invoke, path.productGet, { publicId: args.productPublicId })
      : null
  }
  const source = detailSources[name]
  if (!source || typeof args[source.arg] !== "string") return null
  return readDetail(invoke, source.path, { [source.param]: args[source.arg] })
}

const METHOD_FIELDS = [
  "name",
  "position",
  "handlerCode",
  "handlerArgs",
  "checkerCode",
  "checkerArgs",
  "enabled",
] as const

/** The fields a payment-method undo compares against a later edit (no version column). */
export function paymentMethodSnapshot(detail: Json): Json {
  const snapshot: Json = {}
  for (const field of METHOD_FIELDS) snapshot[field] = detail[field] ?? null
  return snapshot
}

function patchedFields(before: Json, patch: Json): Json {
  const restored: Json = {}
  for (const field of Object.keys(patch)) restored[field] = before[field]
  return restored
}

function updateBefore(args: Json, before: Json): Before {
  const translations = Array.isArray(args.translations)
    ? Array.isArray(before.translations)
      ? (before.translations as unknown[])
      : []
    : undefined
  return {
    patch: patchedFields(before, (args.patch ?? {}) as Json),
    ...(translations ? { translations } : {}),
  }
}

/** Builds the undo payload after a write; only fields the call actually patched are stored. */
export async function captureUndo(
  name: string,
  invoke: Invoke,
  input: unknown,
  before: Json | null,
  result: unknown,
): Promise<UndoRecord | null> {
  const args = (input ?? {}) as Json
  const out = (result ?? {}) as Json
  if (
    (name === "promotions_create" || name === "promotions_duplicate") &&
    typeof out.publicId === "string"
  ) {
    return { kind: "promotion.create", publicId: out.publicId, versionAfter: Number(out.version) }
  }
  if (name === "payment_methods_create" && typeof out.code === "string") {
    // No version column: keep a snapshot so undo can tell a later human edit apart. The record
    // stays even when unreadable, since the drafts list is built from it.
    const after = await readDetail(invoke, path.paymentMethodGet, { code: out.code })
    return {
      kind: "paymentMethod.create",
      publicId: out.code,
      after: after ? paymentMethodSnapshot(after) : null,
    }
  }
  if (name === "payment_methods_update") {
    if (!before) return null
    const code = typeof out.code === "string" ? out.code : args.code
    if (typeof code !== "string") return null
    const after = await readDetail(invoke, path.paymentMethodGet, { code })
    if (!after) return null
    return {
      kind: "paymentMethod.update",
      publicId: code,
      before: { patch: patchedFields(before, (args.patch ?? {}) as Json) },
      after: paymentMethodSnapshot(after),
    }
  }
  const publicId = typeof out.publicId === "string" ? out.publicId : null
  if (!publicId) return null
  const versionAfter = Number(out.version)
  if (name === "products_create" || name === "products_duplicate") {
    return { kind: "product.create", publicId, versionAfter }
  }
  if (name === "products_update") {
    if (!before) return null
    return { kind: "product.update", publicId, versionAfter, before: updateBefore(args, before) }
  }
  if (name === "products_variants_create" && typeof args.productPublicId === "string") {
    return { kind: "variant.create", productPublicId: args.productPublicId, publicId }
  }
  if (name === "products_variants_update" && typeof args.productPublicId === "string") {
    if (!before) return null
    const variants = Array.isArray(before.variants) ? (before.variants as Json[]) : []
    const variant = variants.find((v) => v.publicId === args.publicId)
    if (!variant) return null
    return {
      kind: "variant.update",
      productPublicId: args.productPublicId,
      publicId,
      versionAfter,
      before: patchedFields(variant, (args.patch ?? {}) as Json),
    }
  }
  if (name === "pages_create" || name === "pages_duplicate") {
    return { kind: "page.create", publicId, versionAfter }
  }
  if (name === "pages_update") {
    if (!before) return null
    return { kind: "page.update", publicId, versionAfter, before: updateBefore(args, before) }
  }
  if (name === "posts_create" || name === "posts_duplicate") {
    return { kind: "post.create", publicId, versionAfter }
  }
  if (name === "posts_update") {
    if (!before) return null
    return { kind: "post.update", publicId, versionAfter, before: updateBefore(args, before) }
  }
  if (name === "collections_create" || name === "collections_duplicate") {
    return { kind: "collection.create", publicId, versionAfter }
  }
  if (name === "collections_update") {
    if (!before) return null
    const base = updateBefore(args, before)
    return {
      kind: "collection.update",
      publicId,
      versionAfter,
      before: { ...base, ...("rule" in args ? { rule: before.rule ?? null } : {}) },
    }
  }
  if (name === "promotions_update") {
    if (!before) return null
    return {
      kind: "promotion.update",
      publicId,
      versionAfter,
      before: patchedFields(before, (args.patch ?? {}) as Json),
    }
  }
  return null
}
