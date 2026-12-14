import { RpcError } from "@openmers/contract"
import { type CompiledScope, withScope } from "@openmers/core"
import { products, productVariants } from "@openmers/db"
import { eq, inArray } from "drizzle-orm"
import type { ApiContext } from "../../rpc/base"
import { adminScope, type Procedure, recordDenial } from "../accessScope"

type Context = Pick<ApiContext, "admin" | "apiKey" | "platform">
type ProductRecord = "products" | "variants"

/** The admin's `products` record policy (allow-all without one). */
export const productScope = (context: Context) => adminScope(context, "products")

/** The policy as a condition on `products` for list queries, `undefined` without one. */
export async function productCondition(context: Context) {
  const scope = await productScope(context)
  return scope.kind === "allowAll" ? undefined : withScope(scope, { table: products }).where
}

/** Whether the policy lets the product (or the variant's product) through. */
async function inScope(
  context: Context,
  scope: CompiledScope,
  record: ProductRecord,
  key: string,
): Promise<boolean> {
  if (scope.kind === "allowAll") return true
  const where =
    record === "products"
      ? eq(products.publicId, key)
      : inArray(
          products.id,
          context.platform.db
            .select({ id: productVariants.productId })
            .from(productVariants)
            .where(eq(productVariants.publicId, key)),
        )
  const rows = await context.platform.db
    .select({ id: products.id })
    .from(products)
    .where(withScope(scope, { table: products, where }).where)
    .limit(1)
  return rows.length > 0
}

/**
 * `recordDenial` plus the record policy: a product (or variant of one) outside the admin's `products`
 * policy is `NOT_FOUND`, like the list and detail reads, so writes cannot reach or probe it.
 */
export async function productDenial(
  context: Context,
  procedure: Procedure,
  record: ProductRecord,
  key: string,
  scope?: CompiledScope,
): Promise<"NOT_FOUND" | "FORBIDDEN" | null> {
  if (!(await inScope(context, scope ?? (await productScope(context)), record, key))) {
    return "NOT_FOUND"
  }
  return recordDenial(context, procedure, record, key)
}

/** `productDenial` for single-record routes: throws the denial as the response error. */
export async function assertProductAccess(
  ...args: Parameters<typeof productDenial>
): Promise<void> {
  const denial = await productDenial(...args)
  if (denial) throw new RpcError(denial)
}

/** A `mayUpdate` gate for bulk upserts, loading the policy once per batch. */
export async function productUpdateGate(context: Context, procedure: Procedure) {
  const scope = await productScope(context)
  return async (publicId: string) =>
    !(await productDenial(context, procedure, "products", publicId, scope))
}

/**
 * A `mayWrite` gate for variant-keyed bulk writes (prices): the variant's product must be in the
 * policy. Without a policy every entry passes and nothing extra is queried.
 */
export async function productVariantGate(context: Context, procedure: Procedure) {
  const scope = await productScope(context)
  if (scope.kind === "allowAll") return async () => true
  return async (publicId: string) =>
    !(await productDenial(context, procedure, "variants", publicId, scope))
}
