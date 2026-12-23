import { adminRoleAssignments, rolePermissions, roles } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { type AtomicStatement, affected, guardedInsertStatement } from "../../../platform"
import { auditStatement, newAuditPublicId } from "../../audit"
import { bumpAdminSessionVersion } from "../session/bumpSessionVersion"
import { assertCanGrant } from "./escalation"
import {
  assertEditable,
  auditActor,
  loadRole,
  mapAccessWriteError,
  roleStillWithin,
  validPermissions,
} from "./statements"
import { type AdminAccessCtx, AdminAccessError } from "./types"

/**
 * Replaces a role's permission set. Every added or removed permission must be held by the actor in
 * every scope the role is assigned in (`canGrant`, via `roles:write`). The write holds only while the
 * scopes and the old set are the checked ones, so an assignment made meanwhile is a `CONFLICT`. All admins holding the role get
 * their `session_version` bumped in the same batch, so the new set applies on their next request.
 */
export async function setRolePermissions(
  ctx: AdminAccessCtx,
  input: { publicId: string; permissions: readonly string[] },
): Promise<{ publicId: string; permissions: string[] }> {
  const p = ctx.platform
  const role = await loadRole(p.db, input.publicId)
  assertEditable(role)
  const next = validPermissions(input.permissions)
  const before = new Set(role.permissions)
  const after = new Set(next)
  const changed = [
    ...next.filter((perm) => !before.has(perm)),
    ...role.permissions.filter((perm) => !after.has(perm)),
  ]
  if (changed.length === 0) return { publicId: input.publicId, permissions: next }

  const scopes = await p.db
    .selectDistinct({ channelId: adminRoleAssignments.channelId })
    .from(adminRoleAssignments)
    .where(eq(adminRoleAssignments.roleId, role.id))
  if (scopes.length === 0) {
    assertCanGrant(ctx.actor.assignments, changed, null, "roles:write")
  }
  for (const scope of scopes) {
    assertCanGrant(ctx.actor.assignments, changed, scope.channelId, "roles:write")
  }

  const auditId = newAuditPublicId()
  const checked = JSON.stringify(scopes.map((scope) => scope.channelId ?? 0))
  const guard = sql`EXISTS (SELECT 1 FROM ${roles} WHERE ${roles.id} = ${role.id})
    AND NOT EXISTS (SELECT 1 FROM admin_role_assignments ra WHERE ra.role_id = ${role.id}
      AND coalesce(ra.channel_id, 0) NOT IN (SELECT "value" FROM json_each(${checked})))
    AND ${roleStillWithin(role.id, role.permissions)}
    AND (SELECT count(*) FROM role_permissions rp WHERE rp.role_id = ${role.id})
      = ${role.permissions.length}`
  // the deletes and inserts below change what the guard reads, so they follow the marker it sets
  const mine = sql`EXISTS (SELECT 1 FROM audit_log WHERE public_id = ${auditId})`
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        publicId: auditId,
        actor: auditActor(ctx),
        action: "roles:write",
        entityType: "role",
        entityPublicId: input.publicId,
        before: { permissions: role.permissions },
        after: { permissions: next },
        requestId: ctx.requestId,
      },
      ctx.now,
      guard,
    ),
    bumpAdminSessionVersion(p.db, { roleId: role.id }, ctx.now, mine),
    p.db
      .delete(rolePermissions)
      .where(and(eq(rolePermissions.roleId, role.id), mine))
      .toSQL(),
    ...next.map((permission) =>
      guardedInsertStatement(
        rolePermissions,
        { roleId: role.id, permission, createdAt: ctx.now },
        mine,
      ),
    ),
    p.db
      .update(roles)
      .set({ updatedAt: ctx.now })
      .where(and(eq(roles.id, role.id), mine))
      .toSQL(),
  ]
  try {
    const result = await p.atomic(stmts)
    if (!affected(result, stmts.length - 1))
      throw new AdminAccessError("CONFLICT", "the role changed meanwhile, try again")
  } catch (error) {
    mapAccessWriteError(error)
  }
  return { publicId: input.publicId, permissions: next }
}
