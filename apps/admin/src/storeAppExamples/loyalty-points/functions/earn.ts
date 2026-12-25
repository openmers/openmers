import type { AppEvent, AppFunction } from "@openmers/app"
import { change, rules } from "../lib/card"

/**
 * After an order is completed, and again after a refund: the order's points follow what was really paid.
 * It sets the order's points instead of adding to them, so running twice changes nothing.
 */
const earn: AppFunction<AppEvent> = async ({ data }, { store }) => {
  const { order } = await store("orders.get", { id: data.order })
  const customer = order.buyer?.customerId
  if (!customer || order.state !== "completed") return
  if (order.currency !== (await store("shop")).currency) return
  const refunded = order.payments.reduce((sum, payment) => sum + payment.refunded, 0)
  const { spend } = await rules(store)
  const points = Math.floor(Math.max(0, order.totalGross - refunded) / spend)
  await change(store, customer, (card) => {
    const before = card.orders[order.id] ?? 0
    if (before === points) return null
    return {
      ...card,
      name: order.buyer?.name ?? card.name,
      points: card.points + points - before,
      orders: { ...card.orders, [order.id]: points },
    }
  })
}

export default earn
