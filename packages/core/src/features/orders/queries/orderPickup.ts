import { orderShippingLines, shippingMethods, stockLocations } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Platform } from "../../../platform"

/** Where the customer collects the order; `null` for an order that is sent to them. */
export type OrderPickup = { name: string; address: string; note: string | null }

export async function orderPickup(
  p: Pick<Platform, "db">,
  orderId: number,
): Promise<OrderPickup | null> {
  const [row] = await p.db
    .select({ location: stockLocations, note: shippingMethods.description })
    .from(orderShippingLines)
    .innerJoin(shippingMethods, eq(shippingMethods.id, orderShippingLines.shippingMethodId))
    .innerJoin(stockLocations, eq(stockLocations.id, shippingMethods.pickupLocationId))
    .where(eq(orderShippingLines.orderId, orderId))
    .limit(1)
  if (!row) return null
  const { location } = row
  const town = [location.postalCode, location.district, location.city, location.region]
  return {
    name: location.name,
    address: [location.addressLine1, location.addressLine2, town.filter(Boolean).join(" ")]
      .filter(Boolean)
      .join(", "),
    note: row.note?.trim() || null,
  }
}
