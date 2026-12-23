import { readValue, servicesIn } from "./times.js"

const KEEP_MS = 60 * 86_400_000

/** After an order: the held time becomes an appointment. A second run finds the same and changes nothing. */
export default async ({ data }, { store }) => {
  const { order } = await store("orders.get", { id: data.order })
  const [booked] = await servicesIn(store, order.lines)
  if (!booked) return
  const field = order.buyer?.checkoutFields.find(({ key }) => key === "slot")
  const picked = readValue(field?.value)
  // staff can create orders without a time; the page lists only real appointments
  if (!picked) return
  const { product, service } = booked
  let key = `${product}/${picked.start}`
  const slot = await store("records.get", { type: "slot", key })
  const clash = slot !== null && slot.data.code !== picked.code
  // paid too late and the time went to someone else: both are shown, the shop has to call one of them
  if (clash) key = `${key} ${order.number}`
  await store("records.put", {
    type: "slot",
    key,
    data: {
      code: picked.code,
      start: picked.start,
      service: service.name,
      minutes: service.minutes,
      order: order.id,
      number: order.number,
      name: order.buyer?.name ?? null,
      phone: order.shippingAddress?.phone ?? null,
      clash,
    },
    expiresAt: Date.parse(`${picked.start.replace(" ", "T")}:00Z`) + KEEP_MS,
  })
  await store("orderInfo.put", {
    order: order.id,
    info: [{ label: { en: "Appointment", tr: "Randevu" }, value: picked.start }],
  })
}
