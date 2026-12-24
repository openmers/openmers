import { adminTwoFactors, adminUsers, adminVerifications } from "@openmers/db"
import { and, eq, like } from "drizzle-orm"
import type { AtomicStatement, Db } from "../../../platform"
import { auditStatement } from "../../audit"
import { bumpAdminSessionVersion } from "../session/bumpSessionVersion"
import { assertCanGrant, roleGrants } from "./escalation"
import { assertNotSelf, assignmentsOf, auditActor, loadAdmin } from "./statements"
import type { AdminAccessCtx } from "./types"

/** Browsers that were told not to ask for a code again are asked again. */
export function forgetTrustedDevicesStatement(db: Db, adminId: number): AtomicStatement {
  return db
    .delete(adminVerifications)
    .where(
      and(
        eq(adminVerifications.value, String(adminId)),
        like(adminVerifications.identifier, "trust-device-%"),
      ),
    )
    .toSQL()
}

/**
 * Turns two-step sign-in off for another admin who lost their phone and recovery codes. Same rule as a
 * suspension: the actor must be able to grant everything the target holds. Open sessions end.
 */
export async function resetTwoFactor(
  ctx: AdminAccessCtx,
  input: { adminId: string },
): Promise<void> {
  const { db } = ctx.platform
  const admin = await loadAdmin(db, input.adminId)
  assertNotSelf(ctx, admin.id)
  for (const a of await assignmentsOf(db, admin.id)) {
    assertCanGrant(
      ctx.actor.assignments,
      roleGrants({ code: a.roleCode, permissions: a.permissions }),
      a.channelId,
      "admins:write",
    )
  }
  await ctx.platform.atomic([
    db.delete(adminTwoFactors).where(eq(adminTwoFactors.adminUserId, admin.id)).toSQL(),
    db
      .update(adminUsers)
      .set({ twoFactorEnabled: false })
      .where(eq(adminUsers.id, admin.id))
      .toSQL(),
    forgetTrustedDevicesStatement(db, admin.id),
    bumpAdminSessionVersion(db, { adminId: admin.id }, ctx.now),
    auditStatement(
      db,
      {
        actor: auditActor(ctx),
        action: "admins:write",
        entityType: "admin_user",
        entityPublicId: input.adminId,
        after: { twoFactor: false },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
  ])
}
