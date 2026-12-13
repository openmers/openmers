import { customerGroupMembers, customerGroups, customers, users } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { affected } from "../../../../platform"
import { auditStatement } from "../../../audit"
import { auditActorOf } from "../../account/auditActor"
import { type CustomerAdminCtx, CustomerError } from "../../types"
import { groupReferenceBlocker } from "./groupReferenceBlocker"

/** A commerce group also drives the customer session, so deleting it bumps every member's version. */
function sessionBump(ctx: CustomerAdminCtx, groupId: number, affectsCommerce: boolean) {
  if (!affectsCommerce) return []
  return [
    ctx.platform.db
      .update(users)
      .set({ sessionVersion: sql`${users.sessionVersion} + 1`, updatedAt: new Date(ctx.now) })
      .where(sql`${users.id} IN (
        SELECT ${customers.userId} FROM ${customerGroupMembers}
        JOIN ${customers} ON ${customers.id} = ${customerGroupMembers.customerId}
        WHERE ${customerGroupMembers.groupId} = ${groupId}
          AND ${customers.userId} IS NOT NULL
      )`)
      .toSQL(),
  ]
}

/** Deletes a manual or smart group only when no promotion, price list, tax rate or policy uses it. */
export async function deleteGroupRecord(
  ctx: CustomerAdminCtx,
  input: { groupPublicId: string; kind: "manual" | "smart" },
): Promise<{ changed: boolean }> {
  const db = ctx.platform.db
  const [group] = await db
    .select({
      id: customerGroups.id,
      kind: customerGroups.kind,
      affectsCommerce: customerGroups.affectsCommerce,
    })
    .from(customerGroups)
    .where(eq(customerGroups.publicId, input.groupPublicId))
    .limit(1)
  if (!group) throw new CustomerError("NOT_FOUND", "group not found")
  if (group.kind !== input.kind) {
    throw new CustomerError("INVALID_INPUT", `${group.kind} group cannot be deleted this way`)
  }
  const used = await groupReferenceBlocker(ctx.platform, group.id)
  if (used) {
    throw new CustomerError("CONFLICT", `group is used by ${used} and cannot be deleted`, {
      reference: used,
    })
  }
  const stmts = [
    ...sessionBump(ctx, group.id, group.affectsCommerce),
    auditStatement(
      db,
      {
        actor: auditActorOf(ctx.actor),
        action: "customers:write",
        entityType: "customer_group",
        entityPublicId: input.groupPublicId,
        after: { deleted: true },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    db.delete(customerGroupMembers).where(eq(customerGroupMembers.groupId, group.id)).toSQL(),
    db.delete(customerGroups).where(eq(customerGroups.id, group.id)).toSQL(),
  ]
  const result = await ctx.platform.atomic(stmts)
  return { changed: affected(result, stmts.length - 1) }
}
