import { customerGroups } from "@openmers/db"
import { desc, eq, type SQL, sql } from "drizzle-orm"
import type { Platform } from "../../../../platform"

export type ManualGroupSummary = {
  publicId: string
  name: string
  description: string | null
  affectsCommerce: boolean
  taxExempt: boolean
  memberCount: number
  createdAt: number
  updatedAt: number
}

export type ListManualGroupsInput = {
  channelId: number
  /** The admin's `customers` record policy; the member count only covers those customers. */
  scoped?: SQL
}

/**
 * Manual groups are store-wide, but their counts are read through the request channel and record
 * policy, so a scoped admin never learns how many customers sit outside their scope.
 */
export async function listManualGroups(
  p: Pick<Platform, "db">,
  input: ListManualGroupsInput,
): Promise<ManualGroupSummary[]> {
  const scoped = input.scoped ? sql` AND ${input.scoped}` : sql``
  const rows = await p.db
    .select({
      publicId: customerGroups.publicId,
      name: customerGroups.name,
      description: customerGroups.description,
      affectsCommerce: customerGroups.affectsCommerce,
      taxExempt: customerGroups.taxExempt,
      createdAt: customerGroups.createdAt,
      updatedAt: customerGroups.updatedAt,
      memberCount: sql<number>`(SELECT count(*) FROM "customer_group_members" AS member
        JOIN "customers" ON "customers"."id" = member."customer_id"
        WHERE member."group_id" = "customer_groups"."id"
          AND EXISTS (SELECT 1 FROM "customer_channels" AS channel
            WHERE channel."customer_id" = "customers"."id"
              AND channel."channel_id" = ${input.channelId})${scoped})`,
    })
    .from(customerGroups)
    .where(eq(customerGroups.kind, "manual"))
    .orderBy(desc(customerGroups.createdAt), desc(customerGroups.id))
  return rows.map((row) => ({
    publicId: row.publicId,
    name: row.name,
    description: row.description,
    affectsCommerce: row.affectsCommerce,
    taxExempt: row.taxExempt,
    memberCount: Number(row.memberCount),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }))
}
