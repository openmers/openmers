import {
  Cake,
  CreditCard,
  Eye,
  ShoppingBag,
  ShoppingCart,
  UserPlus,
  Users,
} from "@openmers/ui/icons"
import type { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

export type Automation = Awaited<ReturnType<typeof rpc.admin.automations.get>>
export type AutomationMessage = Automation["messages"][number]
export type Trigger = Automation["trigger"]

/** What starts an automation, and what the wait of its first message is counted from. */
export const TRIGGERS: Record<Trigger, { label: string; after: string; icon: typeof Users }> = {
  subscribed: {
    label: m.aut_trigger_subscribed(),
    after: m.after_they_subscribe(),
    icon: UserPlus,
  },
  order_placed: {
    label: m.aut_trigger_order(),
    after: m.aut_after_order(),
    icon: ShoppingBag,
  },
  cart_abandoned: {
    label: m.aut_trigger_cart(),
    after: m.aut_after_cart(),
    icon: ShoppingCart,
  },
  checkout_abandoned: {
    label: m.aut_trigger_checkout(),
    after: m.aut_after_checkout(),
    icon: CreditCard,
  },
  product_viewed: { label: m.aut_trigger_viewed(), after: m.aut_after_viewed(), icon: Eye },
  group_joined: { label: m.aut_trigger_group(), after: m.aut_after_group(), icon: Users },
  birthday: { label: m.aut_trigger_birthday(), after: m.aut_after_birthday(), icon: Cake },
}

export const TRIGGER_ORDER = Object.keys(TRIGGERS) as Trigger[]

/** When a message goes out, in words: "24 hours after the message before". */
export function waitText(waitHours: number, index: number, trigger: Trigger): string {
  const after = index === 0 ? TRIGGERS[trigger].after : m.aut_after_message()
  if (waitHours === 0) return m.right({ after })
  return waitHours % 24 === 0
    ? m.wait_days({ count: waitHours / 24, after })
    : m.wait_hours({ count: waitHours, after })
}

type Timing = Pick<AutomationMessage, "orderNumber" | "unlessOrdered">

/** To whom a message goes, in words; empty when to everybody. */
export function conditionText({ orderNumber, unlessOrdered }: Timing): string {
  const parts = [
    ...(orderNumber === null
      ? []
      : [orderNumber === 1 ? m.aut_if_first_order() : m.aut_if_nth_order({ number: orderNumber })]),
    ...(unlessOrdered ? [m.aut_if_not_ordered()] : []),
  ]
  return parts.join(" · ")
}
