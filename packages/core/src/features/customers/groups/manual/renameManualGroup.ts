import { customerGroups } from "@openmers/db"
import { eq } from "drizzle-orm"
import { auditStatement } from "../../../audit"
import { auditActorOf } from "../../account/auditActor"
import { type CustomerAdminCtx, CustomerError } from "../../types"

export type RenameManualGroupInput = { groupPublicId: string; name: string }

/** Renames a manual group; the API layer refuses this for channel-bound or record-scoped admins. */
export async function renameManualGroup(
  ctx: CustomerAdminCtx,
  input: RenameManualGroupInput,
): Promise<{ changed: boolean }> {
  const name = input.name.trim()
  if (!name) throw new CustomerError("INVALID_INPUT", "group name is required")
  const db = ctx.platform.db
  const [group] = await db
    .select({ id: customerGroups.id, kind: customerGroups.kind, name: customerGroups.name })
    .from(customerGroups)
    .where(eq(customerGroups.publicId, input.groupPublicId))
    .limit(1)
  if (!group) throw new CustomerError("NOT_FOUND", "group not found")
  if (group.kind !== "manual")
    throw new CustomerError("INVALID_INPUT", "smart group cannot be renamed")
  if (group.name === name) return { changed: false }
  const result = await ctx.platform.atomic([
    auditStatement(
      db,
      {
        actor: auditActorOf(ctx.actor),
        action: "customers:write",
        entityType: "customer_group",
        entityPublicId: input.groupPublicId,
        before: { name: group.name },
        after: { name },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    db
      .update(customerGroups)
      .set({ name, updatedAt: ctx.now })
      .where(eq(customerGroups.id, group.id))
      .toSQL(),
  ])
  return { changed: (result[result.length - 1] ?? 0) > 0 }
}
