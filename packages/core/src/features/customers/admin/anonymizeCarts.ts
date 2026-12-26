import { cartLines, carts, orderGuestAccess, orders } from "@openmers/db"
import { and, eq, inArray, isNull, ne, or, type SQL, sql } from "drizzle-orm"
import type { AtomicStatement, Db } from "../../../platform"

/**
 * Erasure statements for carts, each gated by `erased` (true only once the batch's guarded
 * customer update ran). Open carts of the customer and active guest carts carrying the same
 * e-mail (case-insensitive) are hard-deleted, which is how expired carts are dropped too;
 * checkout reservations keep their own snapshot and have no FK to the cart. Remaining
 * non-active carts of either kind lose their e-mail and addresses.
 */
export function cartErasureStatements(
  db: Db,
  customerId: number,
  email: string,
  erased: SQL,
): AtomicStatement[] {
  const owned = or(
    eq(carts.customerId, customerId),
    and(isNull(carts.customerId), sql`lower(${carts.email}) = lower(${email})`),
  )
  const active = and(owned, inArray(carts.status, ["active", "awaiting_approval"]), erased)
  return [
    db
      .delete(cartLines)
      .where(sql`${cartLines.cartId} IN (SELECT ${carts.id} FROM ${carts} WHERE ${active})`)
      .toSQL(),
    db.delete(carts).where(active).toSQL(),
    db
      .update(carts)
      .set({ email: null, shippingAddress: null, billingAddress: null })
      .where(and(owned, ne(carts.status, "active"), erased))
      .toSQL(),
  ]
}

/** Whoever still has an order e-mail could read the name and address on the order through its link. */
export function orderLinkErasureStatement(
  db: Db,
  customerId: number,
  erased: SQL,
): AtomicStatement {
  const theirs = sql`${orderGuestAccess.orderId} IN
    (SELECT ${orders.id} FROM ${orders} WHERE ${orders.customerId} = ${customerId})`
  return db.delete(orderGuestAccess).where(and(theirs, erased)).toSQL()
}
