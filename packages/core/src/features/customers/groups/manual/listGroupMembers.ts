import { customerGroups } from "@openmers/db"
import type { SQL } from "drizzle-orm"
import { eq } from "drizzle-orm"
import type { Platform } from "../../../../platform"
import {
  ADMIN_CUSTOMER_PAGE_MAX,
  type AdminCustomerSummary,
  listAdminCustomers,
} from "../../admin/listCustomers"
import { CustomerError } from "../../types"

export type ListGroupMembersInput = {
  groupPublicId: string
  channelId: number
  cursor?: string
  limit?: number
  /** The admin's `customers` record policy. */
  scoped?: SQL
}

/** Members of one manual group, visible through the request channel and record policy. */
export async function listGroupMembers(
  p: Pick<Platform, "batch" | "db">,
  input: ListGroupMembersInput,
): Promise<{ items: AdminCustomerSummary[]; nextCursor: string | null }> {
  const [group] = await p.db
    .select({ kind: customerGroups.kind })
    .from(customerGroups)
    .where(eq(customerGroups.publicId, input.groupPublicId))
    .limit(1)
  if (!group) throw new CustomerError("NOT_FOUND", "group not found")
  if (group.kind !== "manual") {
    throw new CustomerError("INVALID_INPUT", "smart group members are rule based")
  }
  return listAdminCustomers(p, {
    channelId: input.channelId,
    cursor: input.cursor,
    limit: Math.min(Math.max(1, Math.trunc(input.limit ?? 50)), ADMIN_CUSTOMER_PAGE_MAX),
    scoped: input.scoped,
    groupPublicId: input.groupPublicId,
  })
}
