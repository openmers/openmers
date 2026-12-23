import { type AdminAccess, getAdminAccess, RpcError } from "@openmers/contract"
import {
  type AdminActor,
  ANONYMOUS_ACTOR,
  authenticateApiKey,
  type Ctx,
  type CtxActor,
  getSetupCompletedAt,
  loadAdminActor,
  type RoleAssignment,
  resolvePermissions,
  setupGate,
} from "@openmers/core"
import { forwardSetCookies } from "../auth/cookies"
import type { ApiInitialContext } from "./base"

/** A machine key behind the request: its grants (for record/channel checks) and its issuer. */
export type ApiKeyGrant = { id: number; createdByAdminId: number; assignments: RoleAssignment[] }

export type AdminGuardResult = { actor: CtxActor; admin?: AdminActor; apiKey?: ApiKeyGrant }

/**
 * Permissions a machine key never exercises, whatever it carries: people, roles, keys, the agent and
 * app installs stay with a signed-in admin. `session` access is refused to keys as well.
 */
const SESSION_ONLY_PERMISSIONS = new Set([
  "admins:read",
  "admins:write",
  "roles:read",
  "roles:write",
  "apiKeys:read",
  "apiKeys:write",
  "agent:use",
  "apps:write",
])

/**
 * `Authorization: Bearer <machine key>`: the key alone authenticates (no cookie fallback), limited to
 * its own permissions in its own channels, further capped by what its issuer currently holds.
 * Unknown, malformed, revoked or expired keys answer 401; a missing
 * permission, another channel or a session-only route answers 403.
 */
async function apiKeyGuard(
  context: GuardInput["context"],
  ctx: Ctx,
  access: AdminAccess,
  authorization: string,
): Promise<AdminGuardResult> {
  const { actor, apiKey } = await apiKeyActor(context.platform, ctx, authorization)
  if (!keyMayUse(actor.permissions, access)) throw new RpcError("FORBIDDEN")
  return { actor, apiKey }
}

/** Whether a key with these permissions may call a route of this access level. */
export function keyMayUse(permissions: ReadonlySet<string>, access: AdminAccess): boolean {
  return access !== "session" && !SESSION_ONLY_PERMISSIONS.has(access) && permissions.has(access)
}

/** The key behind the header with what it may do in this channel; 401 without a valid one. */
export async function apiKeyActor(
  platform: ApiInitialContext["platform"],
  ctx: Ctx,
  authorization: string,
) {
  const bearer = /^Bearer +(\S+) *$/i.exec(authorization)?.[1]
  const key = bearer ? await authenticateApiKey(platform, bearer, ctx.now) : null
  if (!key) throw new RpcError("UNAUTHENTICATED")
  // Extra per-key budget on top of the per-client one of the middleware: one key across many IPs.
  const limit = await platform.rateLimit(`apiKey:${key.id}`)
  if (!limit.ok) throw new RpcError("RATE_LIMITED")
  const assignments: RoleAssignment[] = key.assignments.map((a) => ({
    ...a,
    permissions: a.permissions.filter((p) => !SESSION_ONLY_PERMISSIONS.has(p)),
  }))
  const permissions = resolvePermissions(assignments, ctx.channel.id)
  return {
    name: key.name,
    actor: { type: "apiKey" as const, id: key.id, permissions },
    apiKey: { id: key.id, createdByAdminId: key.createdByAdminId, assignments },
  }
}

type GuardInput = {
  context: Pick<ApiInitialContext, "platform" | "adminAuth" | "reqHeaders" | "resHeaders" | "https">
  ctx: Ctx
  /** Router path; the first element is `admin`. */
  path: readonly string[]
  /** The route's contract procedure (or any `{ access }`); missing access is closed. */
  procedure: { access?: AdminAccess }
}

/**
 * The single gate of the Admin surface (from the route's context middleware, once per request):
 * 1) setup gate (`setupGate`), 2) the procedure's access (closed if missing, 403),
 * 3) `om_a` session → `loadAdminActor` (admin + channel permissions; 401 if missing), or a machine
 *    key when an `Authorization: Bearer` header is present (`apiKeyGuard`),
 * 4) 403 if the actor lacks the permission in the meta.
 */
export async function requirePermission(input: GuardInput): Promise<AdminGuardResult> {
  const { context, ctx } = input
  const access = getAdminAccess(input.procedure)
  const authorization = context.reqHeaders.get("authorization")
  // Only a Bearer credential takes the key path; other schemes (e.g. Basic from a proxy) fall through to the session.
  const bearer = authorization !== null && /^Bearer\b/i.test(authorization)
  // Side by side: on Cloudflare every read is a round trip to the database.
  const [setupCompletedAt, result] = await Promise.all([
    getSetupCompletedAt(context.platform),
    access && access !== "public" && !bearer
      ? context.adminAuth.api.getSession({ headers: context.reqHeaders, returnHeaders: true })
      : null,
  ])
  const gate = setupGate({
    surface: "admin",
    procedure: input.path.slice(1).join("."),
    setupCompletedAt,
  })
  if (!gate.allow) throw new RpcError(gate.reason)

  if (!access) throw new RpcError("FORBIDDEN")
  if (access === "public") return { actor: { ...ANONYMOUS_ACTOR, permissions: new Set() } }
  if (bearer) return apiKeyGuard(context, ctx, access, authorization)
  if (!result) throw new RpcError("UNAUTHENTICATED")

  // Sliding session: if the expiry was extended, the renewed cookie is carried onto the response.
  forwardSetCookies(result.headers, context.resHeaders, context.https)
  const session = result.response
  if (!session) throw new RpcError("UNAUTHENTICATED")

  const admin = await loadAdminActor(context.platform, {
    adminUserId: Number(session.user.id),
    sessionVersion: Number(session.session.sessionVersion),
    channelId: ctx.channel.id,
  })
  if (!admin) throw new RpcError("UNAUTHENTICATED")
  if (access !== "session" && !admin.permissions.has(access)) throw new RpcError("FORBIDDEN")
  return { actor: { type: "admin", id: admin.id, permissions: admin.permissions }, admin }
}
