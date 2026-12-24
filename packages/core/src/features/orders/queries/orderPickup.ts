import { orderShippingLines, shippingMethods, stockLocations } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Platform } from "../../../platform"

/** Where the customer collects the order; `null` for an order that is sent to them. */
export type OrderPickup = { name: string; address: string; note: string | null }

type Street = Pick<
  typeof stockLocations.$inferSelect,
  "addressLine1" | "addressLine2" | "postalCode" | "district" | "city" | "region"
>

/** Address of a location on one line. */
export function locationAddress(at: Street): string {
  const town = [at.postalCode, at.district, at.city, at.region].filter(Boolean).join(" ")
  return [at.addressLine1, at.addressLine2, town].filter(Boolean).join(", ")
}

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
  return {
    name: row.location.name,
    address: locationAddress(row.location),
    note: row.note?.trim() || null,
  }
}
