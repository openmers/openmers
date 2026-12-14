import { customerGroups } from "@openmers/db"
import { sql } from "drizzle-orm"
import { affected, guardedInsertStatement } from "../../../../platform"
import { auditStatement } from "../../../audit"
import { newPublicId } from "../../../ids"
import { auditActorOf } from "../../account/auditActor"
import { type CustomerAdminCtx, CustomerError } from "../../types"
import { validateRule } from "./ruleSchema"

/** At most 20 smart groups (docs/05-ticaret/11-musteriler.md section 5). */
export const SMART_GROUP_LIMIT = 20

export type CreateSmartGroupInput = {
  name: string
  description?: string | null
  /** Untrusted rule JSON; validated here so the API and the agent share one check. */
  rule: unknown
}

/** Creates a smart group from a validated rule; membership is evaluated from the rule, not stored. */
export async function createSmartGroup(
  ctx: CustomerAdminCtx,
  input: CreateSmartGroupInput,
): Promise<{ publicId: string }> {
  const name = input.name.trim()
  if (!name) throw new CustomerError("INVALID_INPUT", "group name is required")
  const checked = validateRule(input.rule)
  if (!checked.ok) {
    throw new CustomerError("INVALID_INPUT", "invalid rule", { errors: checked.errors })
  }
  const p = ctx.platform
  const publicId = newPublicId("cgr_")
  // The limit is part of the insert, so concurrent creates cannot pass it together.
  const result = await p.atomic([
    guardedInsertStatement(
      customerGroups,
      {
        publicId,
        name,
        description: input.description ?? null,
        kind: "smart",
        rule: checked.rule,
        affectsCommerce: false,
        ruleVersion: 0,
        createdAt: ctx.now,
        updatedAt: ctx.now,
      },
      sql`(SELECT count(*) FROM ${customerGroups} WHERE ${customerGroups.kind} = 'smart') < ${SMART_GROUP_LIMIT}`,
    ),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "customers:write",
        entityType: "customer_group",
        entityPublicId: publicId,
        after: { name, kind: "smart", rule: checked.rule },
        requestId: ctx.requestId,
      },
      ctx.now,
      sql`EXISTS (SELECT 1 FROM ${customerGroups} WHERE ${customerGroups.publicId} = ${publicId})`,
    ),
  ])
  if (!affected(result, 0)) {
    throw new CustomerError("LIMIT_EXCEEDED", `at most ${SMART_GROUP_LIMIT} smart groups`)
  }
  return { publicId }
}
