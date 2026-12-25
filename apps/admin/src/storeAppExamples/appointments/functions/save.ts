import type { AppFunction } from "@openmers/app"
import type { Service } from "../lib/records"

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

type Input = { product: string } & (
  | { remove: true }
  | ({ remove?: undefined; closed?: string[] } & Pick<Service, "minutes" | "hours">)
)

/** Saves what is offered for one product; `remove` ends it. Appointments already made stay. */
const save: AppFunction<Input> = async (input, { store }) => {
  const { product } = input
  if (input.remove) return store("records.remove", { type: "service", key: product })
  const { minutes, hours, closed = [] } = input
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 720) {
    throw new Error("The length must be between 5 and 720 minutes")
  }
  for (const [from, to] of Object.values(hours)) {
    if (!TIME.test(from) || !TIME.test(to) || from >= to) throw new Error("Check the opening hours")
  }
  const found = await store("products.get", { publicId: product })
  const data: Service = {
    name: found.translations[0]?.name ?? product,
    skus: found.variants.map(({ sku }) => sku),
    minutes,
    hours,
    closed,
  }
  await store("records.put", { type: "service", key: product, data })
}

export default save
