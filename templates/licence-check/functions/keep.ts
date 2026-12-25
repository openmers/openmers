import type { AppEvent, AppFunction } from "@openmers/app"
import { licenceOf, type Sale } from "../lib/register"

/** After an order: keeps until when its licence holds. */
const keep: AppFunction<AppEvent> = async ({ data }, { store }) => {
  const { order } = await store("orders.get", { id: data.order })
  const field = order.buyer?.checkoutFields.find(({ key }) => key === "licence")
  const licence = field && (await licenceOf(store, field.value))
  if (!licence) return
  const sale: Sale = { ...licence, number: order.number }
  await store("records.put", { type: "sale", key: order.id, data: sale })
}

export default keep
