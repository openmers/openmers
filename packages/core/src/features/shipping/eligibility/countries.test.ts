import { expect, it } from "vitest"
import type { Zone } from "../../tax/types"
import { deliveryCountries } from "./countries"

const zone = (id: number, ...countries: string[]): Zone => ({
  id,
  publicId: `zon_${id}`,
  name: String(id),
  members: countries.map((country) => ({ country, region: null })),
})
const zones = [zone(1, "TR"), zone(2, "FR", "DE", "TR"), zone(3, "US")]

it("lists the countries of the channel's zoned methods once", () => {
  const methods = [
    { zoneId: 1, channelIds: [1] },
    { zoneId: 2, channelIds: [1, 2] },
    { zoneId: 3, channelIds: [2] },
    { zoneId: null, channelIds: [2] },
  ]
  expect(deliveryCountries(methods, 1, zones)).toEqual(["DE", "FR", "TR"])
  expect(deliveryCountries(methods, 2, zones)).toBeNull()
  expect(deliveryCountries(methods, 3, zones)).toBeNull()
})
