import { RpcError } from "@openmers/contract"
import { type CustomerAddress, locationAddress, type Platform, updateCart } from "@openmers/core"
import { stockLocations } from "@openmers/db"
import { and, eq, inArray } from "drizzle-orm"
import { channelAddressChecker } from "./checkoutAddress"
import type { LoadedCart } from "./current"
import type { Context } from "./mutate"

type Buyer = { firstName: string; lastName: string; phone?: string }
type Place = {
  method: string
  name: string
  address: string
  note: string | null
  amount: number
  /** The cart is collected here. */
  chosen: boolean
}

const STREET = ["addressLine1", "addressLine2", "city", "region", "district", "postalCode"] as const

/** The place's address in the buyer's name: tax and the order page then work as for any order. */
function buyerAt(location: typeof stockLocations.$inferSelect, buyer: Buyer) {
  const street = STREET.flatMap((key) => (location[key] ? [[key, location[key]]] : []))
  return { ...buyer, ...Object.fromEntries(street), country: location.countryCode }
}

/**
 * Places where this cart can be collected without an address of the buyer. A place whose own address
 * is incomplete, or a shop that asks buyers for more than a name and a phone, offers none here; its
 * pickup methods stay in the list of shipping methods.
 */
export async function pickupPlaces(
  ctx: { platform: Pick<Platform, "db"> },
  { data, totals }: Pick<LoadedCart, "data" | "totals">,
  channelId: number,
) {
  const options = totals.shipping.options.filter((option) => option.pickupLocationId !== null)
  if (options.length === 0 || data.cart.draft?.shippingAmount != null) return []
  const { db } = ctx.platform
  const ids = options.map((option) => option.pickupLocationId ?? 0)
  const rows = await db
    .select()
    .from(stockLocations)
    .where(and(inArray(stockLocations.id, ids), eq(stockLocations.pickupEnabled, true)))
  const check = await channelAddressChecker(db, channelId)
  return options.flatMap((option) => {
    const location = rows.find((row) => row.id === option.pickupLocationId)
    if (!location) return []
    let address: CustomerAddress
    try {
      address = check(
        buyerAt(location, { firstName: "A", lastName: "B", phone: "+12125550100" }),
        true,
      )
    } catch {
      return []
    }
    const saved = data.cart.shippingAddress
    const place: Place = {
      method: option.publicId,
      name: location.name,
      address: locationAddress(location),
      note: option.description ?? null,
      amount: option.amount,
      chosen:
        totals.shipping.methodId === option.methodId &&
        saved?.addressLine1 === address.addressLine1 &&
        saved?.city === address.city,
    }
    return [{ place, to: (buyer: Buyer) => check(buyerAt(location, buyer), true), option }]
  })
}

/** The buyer collects the cart: their name, the place's address and its method in one write. */
export async function choosePickup(
  context: Context,
  cart: LoadedCart,
  input: Buyer & { method: string; email: string; version?: number },
) {
  const places = await pickupPlaces(context, cart, context.ctx.channel.id)
  const found = places.find(({ place }) => place.method === input.method)
  if (!found) throw new RpcError("INVALID_INPUT", { message: "unknown pickup place" })
  const { firstName, lastName, phone } = input
  return updateCart(context.ctx, {
    cartPublicId: cart.data.cart.publicId,
    version: input.version ?? cart.data.cart.version,
    patch: {
      shippingAddress: found.to({ firstName, lastName, ...(phone ? { phone } : {}) }),
      billingAddress: null,
      shippingMethodId: found.option.methodId,
      email: input.email,
    },
  })
}
