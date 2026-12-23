import type { AtomicStatement } from "../../platform"
import { auditStatement } from "../audit"
import { type ContentCtx, ContentError } from "./types"

/** `Beden Tablosu` → `beden-tablosu`. */
export function contentHandle(text: string): string {
  const handle = text
    .toLowerCase()
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
  return handle || "entry"
}

export function contentAudit(
  { platform, actor, now, requestId }: ContentCtx,
  action: string,
  entityType: "content_type" | "content_entry",
  id: string,
  after?: unknown,
): AtomicStatement {
  const { type } = actor
  const staff = type === "admin" || type === "app" || type === "apiKey"
  return auditStatement(
    platform.db,
    {
      actor: staff ? { type, id: actor.id } : { type: "system" },
      action: `content:${action}`,
      entityType,
      entityPublicId: id,
      after,
      requestId,
    },
    now,
  )
}

/** Runs a write; a handle already in use is a conflict the merchant can fix. */
export async function uniqueHandle<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/UNIQUE/i.test(message) && /handle/i.test(message)) {
      throw new ContentError("CONTENT_CONFLICT", "this handle is already in use")
    }
    throw error
  }
}
