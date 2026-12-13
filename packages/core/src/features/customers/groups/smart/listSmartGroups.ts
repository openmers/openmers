import { customerGroups } from "@openmers/db"
import { desc, eq, type SQL } from "drizzle-orm"
import type { Platform } from "../../../../platform"
import { previewRule } from "./previewRule"

export type SmartGroupSummary = {
  publicId: string
  name: string
  description: string | null
  affectsCommerce: boolean
  rule: Record<string, unknown>
  ruleVersion: number
  memberCount: number
  createdAt: number
  updatedAt: number
}

export type ListSmartGroupsInput = {
  channelId: number
  now: number
  /** The admin's `customers` record policy; the preview count only covers those customers. */
  scoped?: SQL
}

/**
 * Smart groups are store-wide, but their preview counts are read through the request channel and
 * record policy, so a scoped admin never learns how many customers sit outside their scope.
 */
export async function listSmartGroups(
  p: Pick<Platform, "db" | "batch">,
  input: ListSmartGroupsInput,
): Promise<SmartGroupSummary[]> {
  const rows = await p.db
    .select({
      publicId: customerGroups.publicId,
      name: customerGroups.name,
      description: customerGroups.description,
      affectsCommerce: customerGroups.affectsCommerce,
      rule: customerGroups.rule,
      ruleVersion: customerGroups.ruleVersion,
      createdAt: customerGroups.createdAt,
      updatedAt: customerGroups.updatedAt,
    })
    .from(customerGroups)
    .where(eq(customerGroups.kind, "smart"))
    .orderBy(desc(customerGroups.createdAt), desc(customerGroups.id))
  return Promise.all(
    rows.map(async (row) => {
      const rule = row.rule ?? {}
      const preview = await previewRule(p, {
        rule,
        channelId: input.channelId,
        now: input.now,
        scoped: input.scoped,
      })
      return {
        publicId: row.publicId,
        name: row.name,
        description: row.description,
        affectsCommerce: row.affectsCommerce,
        rule,
        ruleVersion: row.ruleVersion,
        memberCount: preview.count,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      }
    }),
  )
}
