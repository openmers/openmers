import {
  accessPolicies,
  customerGroupMembers,
  customerGroups,
  customers,
  priceListTargets,
  promotions,
  taxRates,
  users,
} from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { affected } from "../../../../platform"
import { auditStatement } from "../../../audit"
import { auditActorOf } from "../../account/auditActor"
import { type CustomerAdminCtx, CustomerError } from "../../types"

/** References that make a group part of live pricing, tax or promotion configuration. */
async function blocker(ctx: CustomerAdminCtx, groupId: number): Promise<string | null> {
  const db = ctx.platform.db
  const [price] = await db
    .select({ one: sql<number>`1` })
    .from(priceListTargets)
    .where(eq(priceListTargets.customerGroupId, groupId))
    .limit(1)
  if (price) return "a price list target"
  const [tax] = await db
    .select({ one: sql<number>`1` })
    .from(taxRates)
    .where(eq(taxRates.customerGroupId, groupId))
    .limit(1)
  if (tax) return "a tax rate"
  const [policy] = await db
    .select({ one: sql<number>`1` })
    .from(accessPolicies)
    .where(sql`${accessPolicies.resource} = 'customers'
      AND EXISTS (
        SELECT 1 FROM json_tree(${accessPolicies.condition}, '$.group_id') AS node
        WHERE node.atom = ${groupId}
      )`)
    .limit(1)
  if (policy) return "a customer access policy"
  const [promotion] = await db
    .select({ one: sql<number>`1` })
    .from(promotions)
    .where(sql`EXISTS (
      SELECT 1 FROM json_each(${promotions.conditions}) AS rule
      WHERE json_extract(rule.value, '$.code') = 'customerGroup'
        AND EXISTS (
          SELECT 1 FROM json_each(json_extract(rule.value, '$.args.groupIds')) AS target
          WHERE target.value = ${groupId}
        )
    )`)
    .limit(1)
  if (promotion) return "a promotion"
  return null
}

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

/** Deletes a manual group only when no promotion, price list or tax rate still points at it. */
export async function deleteManualGroup(
  ctx: CustomerAdminCtx,
  input: { groupPublicId: string },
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
  if (group.kind !== "manual")
    throw new CustomerError("INVALID_INPUT", "smart group cannot be deleted")
  const used = await blocker(ctx, group.id)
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
