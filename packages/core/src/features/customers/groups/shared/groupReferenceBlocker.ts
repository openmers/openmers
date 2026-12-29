import {
  accessPolicies,
  automations,
  emailCampaigns,
  priceListTargets,
  promotions,
  taxRates,
} from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import type { Platform } from "../../../../platform"

/**
 * References that make a group part of live pricing, tax, promotion or access-policy configuration;
 * a group used by any of them cannot be deleted.
 */
export async function groupReferenceBlocker(
  p: Pick<Platform, "db">,
  groupId: number,
): Promise<string | null> {
  const db = p.db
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
  const [campaign] = await db
    .select({ one: sql<number>`1` })
    .from(emailCampaigns)
    .where(sql`${emailCampaigns.groupId} = ${groupId} AND ${emailCampaigns.stoppedAt} IS NULL
      AND (${emailCampaigns.status} = 'draft'
        OR ${emailCampaigns.queuedCount} < ${emailCampaigns.recipientCount})`)
    .limit(1)
  if (campaign) return "an e-mail campaign that has not gone out yet"
  const [automation] = await db
    .select({ one: sql<number>`1` })
    .from(automations)
    .where(eq(automations.groupId, groupId))
    .limit(1)
  if (automation) return "an automation"
  return null
}
