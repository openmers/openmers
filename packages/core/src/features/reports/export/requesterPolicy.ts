import { accessPolicies, adminRoleAssignments } from "@openmers/db"
import { and, eq, inArray, or } from "drizzle-orm"
import type { Platform } from "../../../platform"
import type { ExportKind } from "./types"

/** The record-policy resources whose rows each kind carries; the loaders cannot apply a policy. */
const POLICY_RESOURCES: Partial<
  Record<ExportKind, readonly ("orders" | "customers" | "products")[]>
> = {
  orders: ["orders", "customers"],
  order_lines: ["orders"],
  customers: ["customers"],
  top_customers: ["orders", "customers"],
  products: ["products"],
  stock: ["products"],
  low_stock: ["products"],
}

/**
 * Whether the requesting admin is bound by a record policy the kind's loader would ignore. The
 * request route refuses such exports; the job re-checks because a policy may be added while it
 * waits. Reads the policy tables directly since `reports` may not depend on `auth` (same targeting
 * as `loadScope`: the admin's own rows plus their roles' rows).
 */
export async function requesterHasPolicy(
  p: Pick<Platform, "db">,
  adminUserId: number,
  kind: ExportKind,
): Promise<boolean> {
  const resources = POLICY_RESOURCES[kind]
  if (!resources) return false
  const roles = p.db
    .select({ id: adminRoleAssignments.roleId })
    .from(adminRoleAssignments)
    .where(eq(adminRoleAssignments.adminUserId, adminUserId))
  const rows = await p.db
    .select({ id: accessPolicies.id })
    .from(accessPolicies)
    .where(
      and(
        inArray(accessPolicies.resource, [...resources]),
        eq(accessPolicies.active, true),
        or(eq(accessPolicies.adminId, adminUserId), inArray(accessPolicies.roleId, roles)),
      ),
    )
    .limit(1)
  return rows.length > 0
}
