import { type AdminAccess, getAdminAccess, RpcError } from "@openmers/contract"
import {
  type CompiledScope,
  loadScope,
  type PolicyResource,
  resolvePermissions,
} from "@openmers/core"
import { channels } from "@openmers/db"
import { and, eq, inArray } from "drizzle-orm"
import type { ApiContext } from "../rpc/base"
import { RECORD_CHANNELS } from "./recordChannels"

export { facetValueKey, redirectKey } from "./recordChannels"

/**
 * The signed-in admin's record-level scope for one resource. The root middleware sets `admin` (or
 * `apiKey`) for every non-public Admin procedure; reaching here without it is a gate bug, not an
 * anonymous read. A machine key is held to the policies of the admin who issued it, so a key cannot
 * step around a record policy its issuer is bound by.
 */
export async function adminScope(
  context: Pick<ApiContext, "admin" | "apiKey" | "platform">,
  resource: PolicyResource,
): Promise<CompiledScope> {
  if (context.apiKey) {
    return loadScope(context.platform.db, { id: context.apiKey.createdByAdminId }, resource)
  }
  if (!context.admin) throw new RpcError("UNAUTHENTICATED")
  return loadScope(context.platform.db, context.admin, resource)
}

export type Procedure = { access?: AdminAccess }

/** Whether the admin holds the procedure's permission in one channel; `null` when it declares none. */
export function channelPermission(
  context: Pick<ApiContext, "admin" | "apiKey">,
  procedure: Procedure,
) {
  const assignments = (context.admin ?? context.apiKey)?.assignments
  if (!assignments) throw new RpcError("UNAUTHENTICATED")
  const permission = getAdminAccess(procedure)
  if (!permission) return null
  return {
    permission,
    holds: (channelId: number) => resolvePermissions(assignments, channelId).has(permission),
  }
}

/**
 * For routes that act on a named channel instead of the request's (channel settings, domains,
 * themes): the guard checked the request channel, so the permission must also be held in the target.
 */
export function assertChannelAccess(
  context: Pick<ApiContext, "admin" | "apiKey">,
  procedure: Procedure,
  channelId: number,
): void {
  if (!channelPermission(context, procedure)?.holds(channelId)) throw new RpcError("FORBIDDEN")
}

const IMPLICIT_DEFAULT_LINK = new Set<keyof typeof RECORD_CHANNELS>([
  "products",
  "variants",
  "media",
  "facets",
  "facetValues",
  "collections",
  "pages",
  "posts",
])

async function withoutDefault(
  context: Pick<ApiContext, "platform">,
  linked: number[],
): Promise<number[]> {
  if (linked.length < 2) return linked
  const rows = await context.platform.db
    .select({ id: channels.id })
    .from(channels)
    .where(and(inArray(channels.id, linked), eq(channels.isDefault, true)))
  const defaults = new Set(rows.map((r) => r.id))
  return linked.filter((id) => !defaults.has(id))
}

/**
 * The guard resolves permissions for the request channel only; this checks the record's own channels
 * with the procedure's permission (an assignment with a `null` channel holds it everywhere).
 * - Read (`*:read`): the record has no channel, or the permission is held in at least one of them.
 * - Write: held in every channel the record is linked to (an unlinked record needs only the guard),
 *   and in every channel of `targetChannels` (the new set of a `setChannels` call).
 * `NOT_FOUND` when no linked channel grants it, so the record's existence does not leak. A missing
 * record passes; the core call reports it.
 */
export async function recordDenial(
  context: Pick<ApiContext, "admin" | "apiKey" | "platform">,
  procedure: Procedure,
  record: keyof typeof RECORD_CHANNELS,
  key: string,
  targetChannels: readonly string[] = [],
): Promise<"NOT_FOUND" | "FORBIDDEN" | null> {
  const access = channelPermission(context, procedure)
  if (!access) return "FORBIDDEN"
  const { permission, holds } = access

  const linked = (await RECORD_CHANNELS[record](context.platform.db, key)).map((r) => r.channelId)
  if (linked.length > 0 && !linked.some(holds)) return "NOT_FOUND"
  if (permission.endsWith(":read")) return null
  // Catalog records are always also linked to the default channel (01-kanallar §2); that implicit link
  // alone must not lock a sub-channel admin out of their own record, so it counts only when it is the
  // sole link.
  const required = IMPLICIT_DEFAULT_LINK.has(record)
    ? await withoutDefault(context, linked)
    : linked
  if (!(required.length > 0 ? required : linked).every(holds)) return "FORBIDDEN"
  if (targetChannels.length === 0) return null
  // Unknown channel ids are left to the core call, which rejects them as invalid input.
  const targets = await context.platform.db
    .select({ id: channels.id })
    .from(channels)
    .where(inArray(channels.publicId, [...targetChannels]))
  return targets.every((t) => holds(t.id)) ? null : "FORBIDDEN"
}

/** `recordDenial` for single-record routes: throws the denial as the response error. */
export async function assertRecordAccess(...args: Parameters<typeof recordDenial>): Promise<void> {
  const denial = await recordDenial(...args)
  if (denial) throw new RpcError(denial)
}
