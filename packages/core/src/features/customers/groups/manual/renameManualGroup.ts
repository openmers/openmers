import { customerGroups } from "@openmers/db"
import { eq } from "drizzle-orm"
import { affected } from "../../../../platform"
import { auditStatement } from "../../../audit"
import { auditActorOf } from "../../account/auditActor"
import { type CustomerAdminCtx, CustomerError } from "../../types"
import { EXEMPT_NEEDS_COMMERCE } from "./createManualGroup"

export type RenameManualGroupInput = {
  groupPublicId: string
  name?: string
  description?: string | null
  taxExempt?: boolean
}

/**
 * Edits a manual group's name, description and whether it pays tax; the API layer refuses this for channel-bound or
 * record-scoped admins because the group is store-wide.
 */
export async function renameManualGroup(
  ctx: CustomerAdminCtx,
  input: RenameManualGroupInput,
): Promise<{ changed: boolean }> {
  if (
    input.name === undefined &&
    input.description === undefined &&
    input.taxExempt === undefined
  ) {
    throw new CustomerError("INVALID_INPUT", "nothing to update")
  }
  const db = ctx.platform.db
  const [group] = await db
    .select({
      id: customerGroups.id,
      kind: customerGroups.kind,
      name: customerGroups.name,
      description: customerGroups.description,
      affectsCommerce: customerGroups.affectsCommerce,
      taxExempt: customerGroups.taxExempt,
    })
    .from(customerGroups)
    .where(eq(customerGroups.publicId, input.groupPublicId))
    .limit(1)
  if (!group) throw new CustomerError("NOT_FOUND", "group not found")
  if (group.kind !== "manual")
    throw new CustomerError("INVALID_INPUT", "smart group cannot be renamed")
  const name = input.name === undefined ? group.name : input.name.trim()
  if (!name) throw new CustomerError("INVALID_INPUT", "group name is required")
  const description =
    input.description === undefined ? group.description : (input.description ?? null)
  const taxExempt = input.taxExempt ?? group.taxExempt
  if (taxExempt && !group.affectsCommerce) {
    throw new CustomerError("INVALID_INPUT", EXEMPT_NEEDS_COMMERCE)
  }
  if (name === group.name && description === group.description && taxExempt === group.taxExempt) {
    return { changed: false }
  }
  const result = await ctx.platform.atomic([
    auditStatement(
      db,
      {
        actor: auditActorOf(ctx.actor),
        action: "customers:write",
        entityType: "customer_group",
        entityPublicId: input.groupPublicId,
        before: {
          name: group.name,
          description: group.description,
          taxExempt: group.taxExempt,
        },
        after: { name, description, taxExempt },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    db
      .update(customerGroups)
      .set({ name, description, taxExempt, updatedAt: ctx.now })
      .where(eq(customerGroups.id, group.id))
      .toSQL(),
  ])
  return { changed: affected(result, result.length - 1) }
}
