import { z } from "zod"
import { auditActorOf } from "../../customers/account/auditActor"
import { setSetting } from "../../settings"
import { RETURN_RULES_KEY, returnRulesSchema } from "../../settings/returnRules"
import {
  descriptionSchema,
  flagSchema,
  maxDaysSchema,
  RETURN_AUTO_APPROVE_KEY,
  RETURN_AUTO_COMPLETE_DELIVERED_KEY,
  RETURN_CUSTOMER_CAN_REQUEST_KEY,
  RETURN_DESCRIPTION_KEY,
  RETURN_MAX_DAYS_KEY,
  type ReturnSettings,
  resolveReturnSettings,
} from "../../settings/returnSettings"
import type { ReturnCtx } from "./types"

export * from "../../settings/returnSettings"

export const returnSettingsPatchSchema = z.object({
  maxDays: maxDaysSchema.optional(),
  description: descriptionSchema.optional(),
  customerCanRequest: flagSchema.optional(),
  autoApprove: flagSchema.optional(),
  autoCompleteDelivered: flagSchema.optional(),
  rules: returnRulesSchema.optional(),
})

export type ReturnSettingsPatch = z.infer<typeof returnSettingsPatchSchema>

/** Writes only the keys present in `patch` to the request channel; each write is audited. */
export async function updateReturnSettings(
  ctx: Pick<ReturnCtx, "platform" | "channelId" | "now" | "actor">,
  patch: ReturnSettingsPatch,
): Promise<ReturnSettings> {
  const actor = auditActorOf(ctx.actor)
  const entries: [string, unknown][] = []
  if (patch.maxDays !== undefined) entries.push([RETURN_MAX_DAYS_KEY, patch.maxDays])
  if (patch.description !== undefined) entries.push([RETURN_DESCRIPTION_KEY, patch.description])
  if (patch.customerCanRequest !== undefined) {
    entries.push([RETURN_CUSTOMER_CAN_REQUEST_KEY, patch.customerCanRequest])
  }
  if (patch.autoApprove !== undefined) entries.push([RETURN_AUTO_APPROVE_KEY, patch.autoApprove])
  if (patch.autoCompleteDelivered !== undefined) {
    entries.push([RETURN_AUTO_COMPLETE_DELIVERED_KEY, patch.autoCompleteDelivered])
  }
  if (patch.rules !== undefined) entries.push([RETURN_RULES_KEY, patch.rules])
  for (const [key, value] of entries) {
    await setSetting(
      ctx.platform,
      { scope: "channel", scopeId: ctx.channelId, key, value },
      ctx.now,
      actor,
    )
  }
  return resolveReturnSettings(ctx.platform.db, ctx.channelId)
}
