import { customerGroupMembers, customerGroups, customers, users } from "@openmers/db"
import { eq, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../../platform"
import { auditStatement } from "../../../audit"
import { insertWithPublicId } from "../../../ids"
import { auditActorOf } from "../../account/auditActor"
import { COMMERCE_GROUP_LIMIT } from "../../session/commerceGroupIds"
import { type CustomerAdminCtx, CustomerError } from "../../types"
import { compileRule } from "../smart/compileRule"
import { validateRule } from "../smart/ruleSchema"

export type CreateManualGroupInput = {
  name: string
  description?: string | null
  /** Price list / promotion / tax / payment target: the group enters the customer session. */
  affectsCommerce: boolean
  /** Members pay no tax; needs `affectsCommerce`. */
  taxExempt?: boolean
  /** Public id of a smart group whose members of this moment it starts with. */
  membersOf?: string
}

export const EXEMPT_NEEDS_COMMERCE = "only a group that affects commerce can be tax exempt"

/** Customers of the channel the smart group holds right now, as a condition on `customers`. */
async function membersOf(ctx: CustomerAdminCtx, channelId: number, publicId: string): Promise<SQL> {
  const [group] = await ctx.platform.db
    .select({ rule: customerGroups.rule })
    .from(customerGroups)
    .where(eq(customerGroups.publicId, publicId))
    .limit(1)
  if (!group) throw new CustomerError("NOT_FOUND", "group not found")
  const checked = validateRule(group.rule)
  if (!checked.ok) throw new CustomerError("INVALID_INPUT", "membersOf takes a smart group")
  return sql`EXISTS (SELECT 1 FROM "customer_channels" cc WHERE cc."customer_id" = ${customers.id}
    AND cc."channel_id" = ${channelId}) AND ${compileRule(checked.rule, { now: ctx.now, channelId })}`
}

/** Fills the new group; whoever is in the most groups a session takes stays out. */
function memberStatements(
  ctx: CustomerAdminCtx,
  publicId: string,
  who: SQL,
  affectsCommerce: boolean,
): AtomicStatement[] {
  const room = affectsCommerce
    ? sql` AND (SELECT count(*) FROM ${customerGroupMembers} m JOIN ${customerGroups} g ON g."id" = m."group_id"
        WHERE m."customer_id" = ${customers.id} AND g."affects_commerce" = 1) < ${COMMERCE_GROUP_LIMIT}`
    : sql``
  const group = sql`(SELECT "id" FROM "customer_groups" WHERE "public_id" = ${publicId})`
  const fill = sqlStatement(sql`INSERT INTO "customer_group_members"
      ("group_id", "customer_id", "source", "added_at")
    SELECT ${group}, ${customers.id}, 'manual', ${ctx.now} FROM ${customers} WHERE ${who}${room}`)
  if (!affectsCommerce) return [fill]
  // the next request of these accounts reads its groups again
  const bump = ctx.platform.db
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1`, updatedAt: new Date(ctx.now) })
    .where(
      sql`${users.id} IN (SELECT c."user_id" FROM "customer_group_members" m
        JOIN "customers" c ON c."id" = m."customer_id" WHERE m."group_id" = ${group})`,
    )
    .toSQL()
  return [fill, bump]
}

/** Manual customer group (11-musteriler §5); smart groups are a separate path. */
export async function createManualGroup(
  ctx: CustomerAdminCtx & { channel: { id: number } },
  input: CreateManualGroupInput,
): Promise<{ publicId: string }> {
  const name = input.name.trim()
  if (!name) throw new CustomerError("INVALID_INPUT", "group name is required")
  if (input.taxExempt && !input.affectsCommerce) {
    throw new CustomerError("INVALID_INPUT", EXEMPT_NEEDS_COMMERCE)
  }
  const p = ctx.platform
  const who = input.membersOf ? await membersOf(ctx, ctx.channel.id, input.membersOf) : undefined
  const publicId = await insertWithPublicId(
    p,
    (id) => [
      p.db
        .insert(customerGroups)
        .values({
          publicId: id,
          name,
          description: input.description ?? null,
          kind: "manual",
          affectsCommerce: input.affectsCommerce,
          taxExempt: input.taxExempt ?? false,
          createdAt: ctx.now,
          updatedAt: ctx.now,
        })
        .toSQL(),
      auditStatement(
        p.db,
        {
          actor: auditActorOf(ctx.actor),
          action: "customers:write",
          entityType: "customer_group",
          entityPublicId: id,
          after: {
            name,
            affectsCommerce: input.affectsCommerce,
            taxExempt: input.taxExempt ?? false,
            membersOf: input.membersOf,
          },
          requestId: ctx.requestId,
        },
        ctx.now,
      ),
      ...(who ? memberStatements(ctx, id, who, input.affectsCommerce) : []),
    ],
    { prefix: "cgr_" },
  )
  return { publicId }
}
