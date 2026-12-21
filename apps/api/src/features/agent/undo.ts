import { RpcError } from "@openmers/contract"
import { listAgentToolCalls, type Platform, setAgentToolUndone } from "@openmers/core"
import type { Invoke } from "./tools/registry"
import { paymentMethodSnapshot, UNDO_WINDOW_MS, type UndoRecord } from "./tools/undo"

export type UndoResult = { undone: number; skipped: { publicId: string; reason: string }[] }

const CHANGED = "changed by someone else"
const TOO_OLD = "too old to undo"
const NOT_FOUND = "not found"

const path = {
  get: ["admin", "products", "get"],
  update: ["admin", "products", "update"],
  remove: ["admin", "products", "delete"],
  variantUpdate: ["admin", "products", "variants", "update"],
  variantRemove: ["admin", "products", "variants", "remove"],
  promotionGet: ["admin", "promotions", "get"],
  promotionUpdate: ["admin", "promotions", "update"],
  promotionRemove: ["admin", "promotions", "delete"],
  paymentMethodGet: ["admin", "paymentMethods", "get"],
  paymentMethodUpdate: ["admin", "paymentMethods", "update"],
  paymentMethodRemove: ["admin", "paymentMethods", "delete"],
  pageUpdate: ["admin", "pages", "update"],
  pageRemove: ["admin", "pages", "delete"],
  postUpdate: ["admin", "posts", "update"],
  postRemove: ["admin", "posts", "delete"],
  collectionUpdate: ["admin", "collections", "update"],
  collectionRemove: ["admin", "collections", "delete"],
} as const

type Detail = {
  version?: number
  variants?: { publicId?: string; version?: number }[]
}

function skipReason(error: unknown): string {
  if (error instanceof RpcError) {
    if (error.code === "CONFLICT") return CHANGED
    if (error.code === "NOT_FOUND") return NOT_FOUND
    return error.message || error.code
  }
  return "the change could not be reversed"
}

async function variantVersion(
  invoke: Invoke,
  productPublicId: string,
  publicId: string,
): Promise<number | null> {
  const product = (await invoke(path.get, { publicId: productPublicId })) as Detail
  const variant = product.variants?.find((v) => v.publicId === publicId)
  return typeof variant?.version === "number" ? variant.version : null
}

async function paymentMethodChanged(
  invoke: Invoke,
  code: string,
  after: Record<string, unknown>,
): Promise<boolean> {
  const current = (await invoke(path.paymentMethodGet, { code })) as Record<string, unknown>
  return JSON.stringify(paymentMethodSnapshot(current)) !== JSON.stringify(after)
}

/** One reverse operation through the normal procedures; `null` = reversed, a string = skip reason. */
async function revert(invoke: Invoke, undo: UndoRecord): Promise<string | null> {
  try {
    if (undo.kind === "product.create") {
      // Delete only the version the agent created; a later human edit makes it a CONFLICT skip.
      await invoke(path.remove, { publicId: undo.publicId, version: undo.versionAfter })
      return null
    }
    if (undo.kind === "promotion.create") {
      // Delete takes no version, so compare it first; a later human edit makes it a CHANGED skip.
      const current = (await invoke(path.promotionGet, { publicId: undo.publicId })) as Detail
      if (current.version !== undo.versionAfter) return CHANGED
      await invoke(path.promotionRemove, { publicId: undo.publicId })
      return null
    }
    if (undo.kind === "paymentMethod.create") {
      // Without a snapshot an edit cannot be ruled out, so keep the method.
      if (!undo.after || (await paymentMethodChanged(invoke, undo.publicId, undo.after))) {
        return CHANGED
      }
      await invoke(path.paymentMethodRemove, { code: undo.publicId })
      return null
    }
    if (undo.kind === "product.update") {
      await invoke(path.update, {
        publicId: undo.publicId,
        version: undo.versionAfter,
        patch: undo.before.patch,
        ...(undo.before.translations ? { translations: undo.before.translations } : {}),
      })
      return null
    }
    if (undo.kind === "variant.create") {
      const version = await variantVersion(invoke, undo.productPublicId, undo.publicId)
      if (version === null) return NOT_FOUND
      await invoke(path.variantRemove, {
        publicId: undo.publicId,
        productPublicId: undo.productPublicId,
        version,
      })
      return null
    }
    if (undo.kind === "variant.update") {
      await invoke(path.variantUpdate, {
        publicId: undo.publicId,
        productPublicId: undo.productPublicId,
        version: undo.versionAfter,
        patch: undo.before,
      })
      return null
    }
    if (
      undo.kind === "page.create" ||
      undo.kind === "post.create" ||
      undo.kind === "collection.create"
    ) {
      const p =
        undo.kind === "page.create"
          ? path.pageRemove
          : undo.kind === "post.create"
            ? path.postRemove
            : path.collectionRemove
      await invoke(p, { publicId: undo.publicId, version: undo.versionAfter })
      return null
    }
    if (undo.kind === "page.update" || undo.kind === "post.update") {
      const p = undo.kind === "page.update" ? path.pageUpdate : path.postUpdate
      await invoke(p, {
        publicId: undo.publicId,
        version: undo.versionAfter,
        patch: undo.before.patch,
        ...(undo.before.translations !== undefined
          ? { translations: undo.before.translations }
          : {}),
      })
      return null
    }
    if (undo.kind === "collection.update") {
      await invoke(path.collectionUpdate, {
        publicId: undo.publicId,
        version: undo.versionAfter,
        patch: undo.before.patch,
        ...(undo.before.translations !== undefined
          ? { translations: undo.before.translations }
          : {}),
        ...("rule" in undo.before ? { rule: undo.before.rule } : {}),
      })
      return null
    }
    if (undo.kind === "promotion.update") {
      await invoke(path.promotionUpdate, {
        publicId: undo.publicId,
        version: undo.versionAfter,
        patch: undo.before,
      })
      return null
    }
    // paymentMethod.update: payment methods have no version, so compare the stored snapshot instead.
    if (await paymentMethodChanged(invoke, undo.publicId, undo.after)) return CHANGED
    await invoke(path.paymentMethodUpdate, {
      code: undo.publicId,
      patch: undo.before.patch,
    })
    return null
  } catch (error) {
    return skipReason(error)
  }
}

/**
 * Reverts one checkpoint (§5): every not-yet-undone write call at or after `messageSeq`, newest first.
 * Calls older than the undo window and records changed in between are skipped and reported; nothing is
 * overwritten silently.
 */
export async function undoCheckpoint(
  p: Pick<Platform, "atomic" | "batch">,
  invoke: Invoke,
  input: { sessionId: number; messageSeq: number },
  now: number,
): Promise<UndoResult> {
  const calls = (await listAgentToolCalls(p, input.sessionId))
    .filter(
      (c) =>
        c.risk === "write" &&
        c.status === "done" &&
        c.undo !== null &&
        c.undoneAt === null &&
        c.messageSeq >= input.messageSeq,
    )
    .reverse()
  const undone: string[] = []
  const skipped: UndoResult["skipped"] = []
  for (const call of calls) {
    const undo = call.undo as UndoRecord
    if (now - call.createdAt > UNDO_WINDOW_MS) {
      skipped.push({ publicId: undo.publicId, reason: TOO_OLD })
      continue
    }
    const reason = await revert(invoke, undo)
    if (reason === null) undone.push(call.callId)
    else skipped.push({ publicId: undo.publicId, reason })
  }
  if (undone.length > 0) {
    await setAgentToolUndone(p, { sessionId: input.sessionId, callIds: undone }, now)
  }
  return { undone: undone.length, skipped }
}

/** Chat line appended after an undo so the history stays append-only (§5). */
export function undoLine(result: UndoResult): string {
  const reasons = [...new Set(result.skipped.map((s) => s.reason))].join("; ")
  const tail = result.skipped.length > 0 ? ` (${reasons})` : ""
  return `Checkpoint reverted: ${result.undone} undone, ${result.skipped.length} skipped${tail}.`
}
