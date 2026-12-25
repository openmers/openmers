import type { AppFunction } from "@openmers/app"
import { all, type Service, type Slot } from "../lib/records"
import { clock, offered } from "../lib/times"

export type Free = { minutes: number; starts: string[] } | null

/** Free times of a product, or null when it is not sold with a time. Visitors can run this. */
const free: AppFunction<{ product?: { id?: unknown } } | null, Free> = async (input, { store }) => {
  const product = String(input?.product?.id ?? "-")
  const service = await store<Service>("records.get", { type: "service", key: product })
  if (!service) return null
  const now = await clock(store)
  const taken = await all<Slot>(store, "slot", {
    prefix: `${product}/`,
    after: `${product}/${now}`,
  })
  const keys = new Set(taken.map(({ key }) => key))
  return {
    minutes: service.data.minutes,
    starts: offered(service.data, now).filter((start) => !keys.has(`${product}/${start}`)),
  }
}

export default free
