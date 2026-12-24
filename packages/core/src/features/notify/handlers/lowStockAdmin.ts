// `stock.low` fan-out (SIRA 238): active admins with stock read/write permission (or SuperAdmin)
// who cover the channel, and the addresses the shop added for its staff, get one `low_stock_admin` row. The event carries the variant and channel;
// the current sellable quantity and threshold are read back here, so a restock before the job runs
// sends nothing.
import {
  adminRoleAssignments,
  adminUsers,
  productTranslations,
  productVariants,
  rolePermissions,
  roles,
  stockLevels,
} from "@openmers/db"
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import type { Platform } from "../../../platform"
import { SUPER_ADMIN_ROLE } from "../../auth"
import { channelAvailableSql, loadLowStockThreshold } from "../../stock"
import { getStaffEmails } from "../admin/staffEmails"
import { buildLowStockAdminData } from "../types"
import { adminLink, type SiteUrls } from "./links"
import { buildNotifyStatements, channelLangFirst } from "./shared"

const STOCK_PERMISSIONS = ["stock:read", "stock:write"] as const

/** Active admins whose role grants a stock permission (or SuperAdmin) and covers this channel. */
async function stockAdminEmails(p: Pick<Platform, "db">, channelId: number): Promise<string[]> {
  const rows = await p.db
    .selectDistinct({ email: adminUsers.email })
    .from(adminUsers)
    .innerJoin(adminRoleAssignments, eq(adminRoleAssignments.adminUserId, adminUsers.id))
    .innerJoin(roles, eq(roles.id, adminRoleAssignments.roleId))
    .leftJoin(
      rolePermissions,
      and(
        eq(rolePermissions.roleId, roles.id),
        inArray(rolePermissions.permission, [...STOCK_PERMISSIONS]),
      ),
    )
    .where(
      and(
        eq(adminUsers.status, "active"),
        or(isNull(adminRoleAssignments.channelId), eq(adminRoleAssignments.channelId, channelId)),
        or(
          eq(roles.code, SUPER_ADMIN_ROLE),
          inArray(rolePermissions.permission, [...STOCK_PERMISSIONS]),
        ),
      ),
    )
  return rows.map((row) => row.email.trim()).filter((email) => email.length > 0)
}

export const createLowStockAdminHandler =
  (urls: SiteUrls): JobHandler =>
  async (job, ctx) => {
    const variantId = job.payload.variant
    const channelId = job.payload.channel
    if (typeof variantId !== "number" || !Number.isInteger(variantId) || variantId < 1) return
    if (typeof channelId !== "number" || !Number.isInteger(channelId)) return
    const p = ctx.platform

    const [variant] = await p.db
      .select({
        publicId: productVariants.publicId,
        productId: productVariants.productId,
        sku: productVariants.sku,
      })
      .from(productVariants)
      .where(and(eq(productVariants.id, variantId), isNull(productVariants.deletedAt)))
      .limit(1)
    if (!variant) return

    const [level] = await p.db
      .select({ available: sql<number>`${channelAvailableSql(variantId, channelId)}` })
      .from(stockLevels)
      // no stock row at all reads as 0 below
      .where(eq(stockLevels.variantId, variantId))
      .limit(1)
    const available = Number(level?.available ?? 0)
    const threshold = await loadLowStockThreshold(p.db, channelId)
    // Restocked before the job ran, or the low bucket is disabled: nothing to report.
    if (threshold <= 0 || available > threshold) return

    const [translation] = await p.db
      .select({ name: productTranslations.name })
      .from(productTranslations)
      .where(
        and(
          eq(productTranslations.productId, variant.productId),
          or(isNull(productTranslations.channelId), eq(productTranslations.channelId, channelId)),
        ),
      )
      // Channel-specific before global, then the channel's own language.
      .orderBy(
        sql`${productTranslations.channelId} IS NULL`,
        channelLangFirst(productTranslations.lang, channelId),
      )
      .limit(1)

    const [admins, staff] = await Promise.all([
      stockAdminEmails(p, channelId),
      getStaffEmails(p.db, channelId),
    ])
    const known = new Set(admins.map((email) => email.toLowerCase()))
    const emails = [...admins, ...staff.filter((email) => !known.has(email))]
    if (emails.length === 0) return

    const data = buildLowStockAdminData({
      productName: translation?.name ?? variant.publicId,
      variantName: variant.sku.trim() || variant.publicId,
      available,
      threshold,
      link: await adminLink(p, urls, channelId, "/admin/stock"),
    })

    const statements = (
      await Promise.all(
        emails.map((recipient) =>
          buildNotifyStatements(p, {
            now: ctx.now,
            sourcePublicId: job.publicId,
            type: "low_stock_admin",
            salesChannelId: channelId,
            recipient,
            data,
          }),
        ),
      )
    ).flat()
    if (statements.length > 0) await p.atomic(statements)
  }
