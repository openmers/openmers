import { customerGroups } from "@openmers/db"
import { eq } from "drizzle-orm"
import { affected } from "../../../../platform"
import { auditStatement } from "../../../audit"
import { auditActorOf } from "../../account/auditActor"
import { type CustomerAdminCtx, CustomerError } from "../../types"
import { validateRule } from "./ruleSchema"

export type UpdateSmartGroupInput = {
  groupPublicId: string
  name?: string
  description?: string | null
  /** Untrusted rule JSON; a replacement bumps `ruleVersion`. */
  rule?: unknown
}

/** Renames a smart group or replaces its rule; nothing is written when the input changes nothing. */
export async function updateSmartGroup(
  ctx: CustomerAdminCtx,
  input: UpdateSmartGroupInput,
): Promise<{ changed: boolean }> {
  const db = ctx.platform.db
  const [group] = await db
    .select({
      id: customerGroups.id,
      kind: customerGroups.kind,
      name: customerGroups.name,
      description: customerGroups.description,
      rule: customerGroups.rule,
      ruleVersion: customerGroups.ruleVersion,
    })
    .from(customerGroups)
    .where(eq(customerGroups.publicId, input.groupPublicId))
    .limit(1)
  if (!group) throw new CustomerError("NOT_FOUND", "group not found")
  if (group.kind !== "smart") throw new CustomerError("INVALID_INPUT", "not a smart group")

  const name = input.name === undefined ? group.name : input.name.trim()
  if (!name) throw new CustomerError("INVALID_INPUT", "group name is required")
  const description =
    input.description === undefined ? group.description : (input.description ?? null)

  let rule = group.rule
  let ruleVersion = group.ruleVersion
  if (input.rule !== undefined) {
    const checked = validateRule(input.rule)
    if (!checked.ok) {
      throw new CustomerError("INVALID_INPUT", "invalid rule", { errors: checked.errors })
    }
    if (JSON.stringify(checked.rule) !== JSON.stringify(group.rule)) {
      rule = checked.rule
      ruleVersion = group.ruleVersion + 1
    }
  }

  const nameChanged = name !== group.name
  const descriptionChanged = description !== group.description
  const ruleChanged = ruleVersion !== group.ruleVersion
  if (!nameChanged && !descriptionChanged && !ruleChanged) return { changed: false }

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
          ruleVersion: group.ruleVersion,
        },
        after: { name, description, rule, ruleVersion },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    db
      .update(customerGroups)
      .set({ name, description, rule, ruleVersion, updatedAt: ctx.now })
      .where(eq(customerGroups.id, group.id))
      .toSQL(),
  ])
  return { changed: affected(result, result.length - 1) }
}
