import { all, clock, offered } from "./times.js"

/** Free times of a product, or null when it is not sold with a time. Visitors can run this. */
export default async (input, { store }) => {
  const product = String(input?.product ?? "")
  const service = await store("records.get", { type: "service", key: product })
  if (!service) return null
  const now = await clock(store)
  const taken = await all(store, "slot", { prefix: `${product}/`, after: `${product}/${now}` })
  const keys = new Set(taken.map(({ key }) => key))
  return {
    minutes: service.data.minutes,
    starts: offered(service.data, now).filter((start) => !keys.has(`${product}/${start}`)),
  }
}
