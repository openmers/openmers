import { RpcError } from "@openmers/contract"
import {
  listAgentDrafts,
  listRecoverableAgentDrafts,
  recoverAgentDraft,
  sqlStatement,
  UNRECOVERABLE_DRAFT_KINDS,
} from "@openmers/core"
import { sql } from "drizzle-orm"
import type { Invoke } from "../../features/agent/tools/invoke"
import { rpcInvoker } from "../../rpc"
import type { ApiContext } from "../../rpc/base"
import { adminId } from "./support"

export type DraftKind = "product" | "promotion" | "paymentMethod"

type PublishItem = { kind: DraftKind; publicId: string }
type PublishResult = { kind: DraftKind; publicId: string; ok: boolean; error?: string }

export async function listDrafts(context: ApiContext) {
  return {
    items: await listAgentDrafts(context.platform, context.ctx.channel.id, adminId(context)),
  }
}

async function productVersion(context: ApiContext, publicId: string): Promise<number | null> {
  const [rows = []] = await context.platform.batch([
    sqlStatement(sql`SELECT "version" FROM "products"
      WHERE "public_id" = ${publicId} AND "deleted_at" IS NULL`),
  ])
  return rows[0] ? Number(rows[0].version) : null
}

async function promotionVersion(context: ApiContext, publicId: string): Promise<number | null> {
  const [rows = []] = await context.platform.batch([
    sqlStatement(sql`SELECT "version" FROM "promotions" WHERE "public_id" = ${publicId}`),
  ])
  return rows[0] ? Number(rows[0].version) : null
}

function failure(error: unknown): string {
  if (error instanceof RpcError) return error.message || error.code
  return "could not publish draft"
}

async function publishOne(
  context: ApiContext,
  invoke: Invoke,
  item: PublishItem,
): Promise<PublishResult> {
  try {
    if (item.kind === "product") {
      const version = await productVersion(context, item.publicId)
      if (version === null) return { ...item, ok: false, error: "product not found" }
      await invoke(["admin", "products", "update"], {
        publicId: item.publicId,
        version,
        patch: { status: "active" },
      })
    } else if (item.kind === "promotion") {
      const version = await promotionVersion(context, item.publicId)
      if (version === null) return { ...item, ok: false, error: "promotion not found" }
      await invoke(["admin", "promotions", "update"], {
        publicId: item.publicId,
        version,
        patch: { enabled: true },
      })
    } else {
      await invoke(["admin", "paymentMethods", "update"], {
        code: item.publicId,
        patch: { enabled: true },
      })
    }
    return { kind: item.kind, publicId: item.publicId, ok: true }
  } catch (error) {
    return { kind: item.kind, publicId: item.publicId, ok: false, error: failure(error) }
  }
}

/** Publishes each draft through the normal admin procedure with the caller's own context. */
export async function publishDrafts(
  context: ApiContext,
  input: { items: PublishItem[] } | PublishItem[],
): Promise<{ items: PublishResult[] }> {
  const items = Array.isArray(input) ? input : input.items
  const invoke = rpcInvoker(context)
  // Only items still listed as agent drafts may be activated here; anything else is refused.
  const drafts = new Set((await listDrafts(context)).items.map((d) => `${d.kind}:${d.publicId}`))
  const results: PublishResult[] = []
  for (const item of items) {
    if (!drafts.has(`${item.kind}:${item.publicId}`)) {
      results.push({ ...item, ok: false, error: "not an agent draft" })
      continue
    }
    results.push(await publishOne(context, invoke, item))
  }
  return { items: results }
}

/** Undone agent-created drafts still soft-deleted within the 7-day recovery window. */
export async function listRecoverableDrafts(context: ApiContext) {
  return {
    items: await listRecoverableAgentDrafts(
      context.platform,
      context.ctx.channel.id,
      Date.now(),
      adminId(context),
    ),
    skippedKinds: [...UNRECOVERABLE_DRAFT_KINDS],
  }
}

const RECOVER_PERMISSION: Record<string, string> = {
  product: "products:write",
  variant: "products:write",
  collection: "products:write",
  page: "pages:write",
  post: "pages:write",
}

/** Restores one soft-deleted draft through core with the caller's own ctx; requires the kind's write permission. */
export async function recoverDraft(
  context: ApiContext,
  input: { kind: string; publicId: string },
): Promise<{ kind: string; publicId: string; ok: boolean; error?: string }> {
  const permission = RECOVER_PERMISSION[input.kind]
  if (!permission) {
    return {
      ...input,
      ok: false,
      error: `recovery is not supported for ${input.kind}`,
    }
  }
  if (!context.ctx.actor.permissions.has(permission)) {
    throw new RpcError("FORBIDDEN", { message: `missing permission: ${permission}` })
  }
  const result = await recoverAgentDraft(context.ctx, input)
  if (result === "restored") return { ...input, ok: true }
  if (result === "conflict") {
    throw new RpcError("CONFLICT", {
      message:
        "cannot restore: an active variant already uses its SKU, or its product is still deleted",
    })
  }
  return { ...input, ok: false, error: "draft not found or not deleted" }
}
