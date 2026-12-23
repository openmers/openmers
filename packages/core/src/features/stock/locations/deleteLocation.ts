import { shippingMethods, stockLevels, stockLocations, stockOrders } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { affected } from "../../../platform"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../../catalog/products/types"
import { type StockCtx, StockError } from "../types"

/** Stock on the shelf or held for an order or an open checkout. */
const inUse = sql`EXISTS (SELECT 1 FROM ${stockLevels} WHERE ${stockLevels.locationId} = ${stockLocations.id}
  AND (${stockLevels.onHand} > 0 OR ${stockLevels.reserved} > 0))`
const isPickup = sql`EXISTS (SELECT 1 FROM ${shippingMethods}
  WHERE ${shippingMethods.pickupLocationId} = ${stockLocations.id})`
const expectsGoods = sql`EXISTS (SELECT 1 FROM ${stockOrders} WHERE ${stockOrders.status} IN ('draft', 'open')
  AND ${stockLocations.id} IN (${stockOrders.locationId}, ${stockOrders.sourceLocationId}))`
const isLast = sql`NOT EXISTS (SELECT 1 FROM "stock_locations" o
  WHERE o."id" <> ${stockLocations.id} AND o."deleted_at" IS NULL)`

/**
 * Deletes an empty warehouse: it leaves every list and sells nothing, while past orders and stock
 * movements keep pointing at it. The conditions are checked again inside the write, so stock that
 * arrives meanwhile is never lost.
 */
export async function deleteLocation(ctx: StockCtx, publicId: string): Promise<void> {
  const p = ctx.platform
  const [location] = await p.db
    .select({
      name: stockLocations.name,
      deletedAt: stockLocations.deletedAt,
      inUse: sql<number>`${inUse}`,
      isPickup: sql<number>`${isPickup}`,
      isLast: sql<number>`${isLast}`,
      expectsGoods: sql<number>`${expectsGoods}`,
    })
    .from(stockLocations)
    .where(eq(stockLocations.publicId, publicId))
    .limit(1)
  if (!location || location.deletedAt !== null) {
    throw new StockError("NOT_FOUND", "location not found")
  }
  if (location.isLast) throw new StockError("CONFLICT", "the last location cannot be deleted")
  if (location.isPickup) {
    throw new StockError("CONFLICT", "a pickup shipping method uses this location; change it first")
  }
  if (location.expectsGoods) {
    throw new StockError(
      "CONFLICT",
      "a transfer or purchase order uses this location; finish or cancel it first",
    )
  }
  const holdsStock = () =>
    new StockError(
      "CONFLICT",
      "this location still has stock or units held for orders; move or ship them first",
    )
  if (location.inUse) throw holdsStock()

  const free = sql`${stockLocations.publicId} = ${publicId} AND ${stockLocations.deletedAt} IS NULL
    AND NOT ${inUse} AND NOT ${isPickup} AND NOT ${isLast} AND NOT ${expectsGoods}`
  const result = await p.atomic([
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "stock:write",
        entityType: "stock_location",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        before: { name: location.name },
        after: { deletedAt: ctx.now },
        requestId: ctx.requestId,
      },
      ctx.now,
      sql`EXISTS (SELECT 1 FROM ${stockLocations} WHERE ${free})`,
    ),
    p.db
      .update(stockLocations)
      .set({ active: false, deletedAt: ctx.now, updatedAt: ctx.now })
      .where(free)
      .toSQL(),
  ])
  if (!affected(result, 1)) throw holdsStock()
}
