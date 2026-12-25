import { m } from "../../paraglide/messages.js"

const subscribed = {
  field: "consent",
  channel: "email",
  purpose: "marketing",
  value: "granted",
}

/** Groups most shops want, to start a new one from. */
export const SMART_GROUP_STARTS: { name: string; rule: Record<string, unknown> }[] = [
  { name: m.start_subscribers(), rule: { all: [subscribed] } },
  { name: m.start_bought_once(), rule: { all: [{ field: "orders_count", op: "=", value: 1 }] } },
  {
    name: m.start_bought_again(),
    rule: { all: [{ field: "orders_count", op: ">=", value: 2 }] },
  },
  { name: m.start_never_bought(), rule: { all: [{ field: "orders_count", op: "=", value: 0 }] } },
  {
    name: m.start_left_cart(),
    rule: { all: [{ field: "abandoned_cart_at", op: "within_days", value: 30 }] },
  },
  {
    name: m.start_gone_quiet(),
    rule: { all: [{ field: "last_order_at", op: "older_than_days", value: 90 }] },
  },
]
