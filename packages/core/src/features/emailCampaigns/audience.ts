import { customerGroupMembers, customerGroups, customers } from "@openmers/db"
import { eq, type SQL, sql } from "drizzle-orm"
import { compileRule, validateRule } from "../customers/groups/smart"
import type { MessageChannel } from "../messages"
import { EmailCampaignError, type EmailCampaignPlatform } from "./types"

type P = Pick<EmailCampaignPlatform, "db">

/** Whom a campaign is for: everybody of the shop who agreed, or only the members of one group. */
export type Audience = {
  channelId: number
  groupId: number | null
  now: number
  /** What they are written to with; e-mail without it. */
  channel?: MessageChannel
}

const NOBODY = sql`0 = 1`

/** Condition on `customers` for the group; a group that is gone leaves nobody, never everybody. */
export async function groupCondition(p: P, audience: Audience): Promise<SQL | undefined> {
  if (audience.groupId === null) return undefined
  const [group] = await p.db
    .select({ kind: customerGroups.kind, rule: customerGroups.rule })
    .from(customerGroups)
    .where(eq(customerGroups.id, audience.groupId))
    .limit(1)
  if (!group) return NOBODY
  if (group.kind === "smart") {
    const checked = validateRule(group.rule)
    return checked.ok ? compileRule(checked.rule, audience) : NOBODY
  }
  return sql`EXISTS (SELECT 1 FROM ${customerGroupMembers}
    WHERE ${customerGroupMembers.groupId} = ${audience.groupId}
      AND ${customerGroupMembers.customerId} = ${customers.id})`
}

export async function groupIdOf(p: P, publicId: string | null): Promise<number | null> {
  if (publicId === null) return null
  const [group] = await p.db
    .select({ id: customerGroups.id })
    .from(customerGroups)
    .where(eq(customerGroups.publicId, publicId))
    .limit(1)
  if (!group) throw new EmailCampaignError("NOT_FOUND", "customer group not found")
  return group.id
}
