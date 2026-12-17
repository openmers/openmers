import { RpcError } from "@openmers/contract"
import { listAgentDrafts, sqlStatement } from "@openmers/core"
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
  const results: PublishResult[] = []
  for (const item of items) results.push(await publishOne(context, invoke, item))
  return { items: results }
}
