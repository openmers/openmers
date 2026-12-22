import type { Zone } from "../../tax/types"
import type { ShippingMethod } from "../types"

/**
 * Countries the channel's methods deliver to, sorted; `null` when one of them ships everywhere or
 * the channel has no method at all (pure).
 */
export function deliveryCountries(
  methods: readonly Pick<ShippingMethod, "zoneId" | "channelIds">[],
  channelId: number,
  zones: readonly Zone[],
): string[] | null {
  const own = methods.filter((method) => method.channelIds.includes(channelId))
  if (own.length === 0 || own.some((method) => method.zoneId === null)) return null
  const zoneIds = new Set(own.map((method) => method.zoneId))
  const members = zones.filter((zone) => zoneIds.has(zone.id)).flatMap((zone) => zone.members)
  return [...new Set(members.map((member) => member.country))].sort()
}
