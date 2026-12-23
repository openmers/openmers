import { adminRoleAssignments, rolePermissions, roles } from "@openmers/db"
import { and, eq, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, affected, type Db } from "../../../platform"
import { auditStatement } from "../../audit"
import { bumpAdminSessionVersion } from "../session/bumpSessionVersion"
import { assertCanGrant, roleGrants } from "./escalation"
import {
  activeSuperAdminRemains,
  assertNotSelf,
  auditActor,
  grantRoleId,
  LAST_SUPERADMIN_MESSAGE,
  loadAdmin,
  loadRole,
  mapAccessWriteError,
  resolveChannel,
} from "./statements"
import {
  type AdminAccessCtx,
  AdminAccessError,
  type AssignmentRef,
  type ResolvedGrant,
} from "./types"

/**
 * Resolves public ids and applies the escalation rule (`admins:write` + every permission of the role in
 * the target scope). Used by `assignRole` and by invites that carry assignments.
 */
export async function resolveGrants(
  ctx: AdminAccessCtx,
  refs: readonly AssignmentRef[],
): Promise<ResolvedGrant[]> {
  const out: ResolvedGrant[] = []
  for (const ref of refs) {
    const role = await loadRole(ctx.platform.db, ref.roleId)
    const channelId = await resolveChannel(ctx.platform.db, ref.channelId)
    assertCanGrant(ctx.actor.assignments, roleGrants(role), channelId, "admins:write")
    out.push({ roleId: role.id, channelId, permissions: role.permissions })
  }
  return out
}

/**
 * Replacing an admin's assignments with `next` takes away every current one not in it; each removal
 * passes the same escalation rule as `unassignRole`. No actor means nothing may be taken away.
 */
export async function assertCanReplaceGrants(
  db: Db,
  actor: AdminAccessCtx["actor"] | undefined,
  adminId: number,
  next: readonly ResolvedGrant[],
): Promise<void> {
  const current = await db
    .select({
      roleId: adminRoleAssignments.roleId,
      channelId: adminRoleAssignments.channelId,
      code: roles.code,
    })
    .from(adminRoleAssignments)
    .innerJoin(roles, eq(roles.id, adminRoleAssignments.roleId))
    .where(eq(adminRoleAssignments.adminUserId, adminId))
  for (const row of current) {
    if (next.some((g) => g.roleId === row.roleId && g.channelId === row.channelId)) continue
    const perms = await db
      .select({ permission: rolePermissions.permission })
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, row.roleId))
    const role = { code: row.code, permissions: perms.map((p) => p.permission) }
    assertCanGrant(actor?.assignments ?? [], roleGrants(role), row.channelId, "admins:write")
  }
}

export type AssignmentInput = AssignmentRef & { adminId: string }

async function prepare(ctx: AdminAccessCtx, input: AssignmentInput) {
  const admin = await loadAdmin(ctx.platform.db, input.adminId)
  assertNotSelf(ctx, admin.id)
  const [grant] = (await resolveGrants(ctx, [input])) as [ResolvedGrant]
  const match = and(
    eq(adminRoleAssignments.adminUserId, admin.id),
    eq(adminRoleAssignments.roleId, grant.roleId),
    sql`coalesce(${adminRoleAssignments.channelId}, 0) = ${grant.channelId ?? 0}`,
  ) as SQL
  const exists = sql`EXISTS (SELECT 1 FROM ${adminRoleAssignments} WHERE ${match})`
  const audit = (action: "assign" | "unassign", when: SQL) =>
    auditStatement(
      ctx.platform.db,
      {
        actor: auditActor(ctx),
        action: "admins:write",
        entityType: "admin_user",
        entityPublicId: input.adminId,
        channelId: grant.channelId ?? undefined,
        after: { [action]: { roleId: input.roleId, channelId: input.channelId } },
        requestId: ctx.requestId,
      },
      ctx.now,
      when,
    )
  return { admin, grant, match, exists, audit }
}

/** Assigns a role in a channel (`null` = every channel); assigning an existing pair writes nothing. */
export async function assignRole(ctx: AdminAccessCtx, input: AssignmentInput): Promise<void> {
  const p = ctx.platform
  const { admin, grant, exists, audit } = await prepare(ctx, input)
  const fresh = sql`NOT ${exists}`
  const stmts: AtomicStatement[] = [
    audit("assign", fresh),
    bumpAdminSessionVersion(p.db, { adminId: admin.id }, ctx.now, fresh),
    p.db
      .insert(adminRoleAssignments)
      .values({
        adminUserId: admin.id,
        roleId: grantRoleId(grant),
        channelId: grant.channelId,
        createdAt: ctx.now,
      })
      .onConflictDoNothing()
      .toSQL(),
  ]
  try {
    await p.atomic(stmts)
  } catch (error) {
    mapAccessWriteError(error)
  }
}

/**
 * Removes one assignment. Same escalation rule as assigning, so a weaker admin cannot strip a
 * stronger one. Removing a SuperAdmin assignment needs another active SuperAdmin to remain
 * (`LAST_SUPERADMIN`), checked in the same statements; the database trigger backs the last row.
 */
export async function unassignRole(ctx: AdminAccessCtx, input: AssignmentInput): Promise<void> {
  const p = ctx.platform
  const { admin, grant, match, exists, audit } = await prepare(ctx, input)
  const removed = sql`sa.admin_user_id = ${admin.id} AND sa.role_id = ${grant.roleId}
    AND coalesce(sa.channel_id, 0) = ${grant.channelId ?? 0}`
  const keeps = sql`(${grant.roleId} <> (SELECT id FROM roles WHERE code = 'SuperAdmin')
    OR ${activeSuperAdminRemains(removed)})`
  const allowed = sql`${exists} AND ${keeps}`
  const stmts: AtomicStatement[] = [
    audit("unassign", allowed),
    bumpAdminSessionVersion(p.db, { adminId: admin.id }, ctx.now, allowed),
    p.db.delete(adminRoleAssignments).where(and(match, keeps)).toSQL(),
  ]
  try {
    const result = await p.atomic(stmts)
    if (!affected(result, stmts.length - 1)) {
      const [row] = await p.db
        .select({ id: adminRoleAssignments.id })
        .from(adminRoleAssignments)
        .where(match)
        .limit(1)
      if (row) throw new AdminAccessError("LAST_SUPERADMIN", LAST_SUPERADMIN_MESSAGE)
      throw new AdminAccessError("NOT_FOUND", "assignment not found")
    }
  } catch (error) {
    mapAccessWriteError(error)
  }
}
