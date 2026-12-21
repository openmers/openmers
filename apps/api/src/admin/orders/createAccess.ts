import { RpcError } from "@openmers/contract"
import { type AmendmentEdit, sqlStatement, withScope } from "@openmers/core"
import {
  customerChannels,
  customers,
  productChannels,
  products,
  productVariants,
  variantChannels,
} from "@openmers/db"
import { and, eq, exists, inArray, sql } from "drizzle-orm"
import type { ApiContext } from "../../rpc/base"
import { adminScope } from "../accessScope"
import { customerScope } from "../customers/access"
import { productScope } from "../products/access"

type Context = Pick<ApiContext, "admin" | "apiKey" | "platform" | "ctx">

/**
 * The order's customer: active, linked to the request channel and inside the admin's customers
 * policy. Anything else reads as `NOT_FOUND`, so a restricted admin cannot probe other customers.
 */
export async function orderCustomer(context: Context, publicId: string) {
  const channelId = context.ctx.channel.id
  const where = and(
    eq(customers.publicId, publicId),
    eq(customers.state, "active"),
    exists(
      context.platform.db
        .select({ one: sql`1` })
        .from(customerChannels)
        .where(
          and(
            eq(customerChannels.customerId, customers.id),
            eq(customerChannels.channelId, channelId),
          ),
        ),
    ),
  )
  const scope = await customerScope(context)
  const [row] = await context.platform.db
    .select({ id: customers.id, publicId: customers.publicId, email: customers.email })
    .from(customers)
    .where(withScope(scope, { table: customers, where }).where)
    .limit(1)
  if (!row) throw new RpcError("NOT_FOUND", { message: "customer not found" })
  return row
}

/**
 * Every variant must be sold in the request channel (product and variant linked, like the shop)
 * and its product inside the admin's products policy; otherwise `NOT_FOUND`.
 */
export async function assertOrderVariants(context: Context, publicIds: string[]): Promise<void> {
  const channelId = context.ctx.channel.id
  const unique = [...new Set(publicIds)]
  const db = context.platform.db
  const where = and(
    inArray(productVariants.publicId, unique),
    exists(
      db
        .select({ one: sql`1` })
        .from(productChannels)
        .where(
          and(eq(productChannels.productId, products.id), eq(productChannels.channelId, channelId)),
        ),
    ),
    exists(
      db
        .select({ one: sql`1` })
        .from(variantChannels)
        .where(
          and(
            eq(variantChannels.variantId, productVariants.id),
            eq(variantChannels.channelId, channelId),
          ),
        ),
    ),
  )
  const scope = await productScope(context)
  const rows = await db
    .select({ id: productVariants.publicId })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(withScope(scope, { table: products, where }).where)
  if (rows.length !== unique.length) {
    throw new RpcError("NOT_FOUND", { message: "variant not found" })
  }
}

/** Variants an amendment adds pass the same channel and products-policy check as order create. */
export async function assertAddedVariants(
  context: Context,
  edits: readonly AmendmentEdit[],
): Promise<void> {
  const ids = edits.flatMap((edit) => (edit.kind === "add" ? [edit.variantId] : []))
  if (ids.length > 0) await assertOrderVariants(context, ids)
}

/**
 * The order settle() will write must be one the admin's orders policy lets them see: it is matched
 * as a row shaped like `orders` (channel, company, shipping region, not assigned), the same
 * view the pending-transfer routes use. Refused as `FORBIDDEN` before anything is written.
 */
export async function assertOrderInScope(
  context: Context,
  region: string | null,
  companyId: number | null,
): Promise<void> {
  const scope = await adminScope(context, "orders")
  if (scope.kind === "allowAll") return
  const [rows = []] = await context.platform.batch([
    sqlStatement(sql`SELECT 1 FROM (SELECT ${context.ctx.channel.id} AS "channel_id",
        CAST(${companyId} AS INTEGER) AS "company_id", CAST(${region} AS TEXT) AS "shipping_region",
        NULL AS "assigned_admin_id") AS "orders" WHERE ${scope.where}`),
  ])
  if (rows.length === 0) {
    throw new RpcError("FORBIDDEN", { message: "order would be outside your orders policy" })
  }
}
