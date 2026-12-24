import type { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

export type Automation = Awaited<ReturnType<typeof rpc.admin.automations.list>>["items"][number]

/** What each automatic e-mail is called, who gets it and what its wait is counted from. */
export const AUTOMATION_KINDS: Record<
  Automation["kind"],
  { name: string; description: string; after: string; unit: "hours" | "days" }
> = {
  welcome: {
    name: m.welcome_new_subscribers(),
    description: m.to_customers_who_say_yes_to_marketing_e(),
    after: m.after_they_subscribe(),
    unit: "hours",
  },
  first_order: {
    name: m.thank_customers_for_their_first_order(),
    description: m.to_customers_who_placed_and_paid_their_first(),
    after: m.after_the_first_order(),
    unit: "hours",
  },
  second_order: {
    name: m.invite_customers_to_a_second_order(),
    description: m.to_customers_who_still_have_only_one_order(),
    after: m.after_the_first_order(),
    unit: "days",
  },
  win_back: {
    name: m.win_customers_back(),
    description: m.to_customers_who_have_not_ordered_again_for(),
    after: m.after_the_last_order(),
    unit: "days",
  },
}

export const UNIT_HOURS = { hours: 1, days: 24 } as const

/** The unit the wait is shown in; days only when it is a whole number of them. */
export const waitUnit = ({ kind, delayHours }: Automation): keyof typeof UNIT_HOURS =>
  AUTOMATION_KINDS[kind].unit === "days" && delayHours % 24 === 0 ? "days" : "hours"

export function waitText(automation: Automation): string {
  const unit = waitUnit(automation)
  const amount = automation.delayHours / UNIT_HOURS[unit]
  const { after } = AUTOMATION_KINDS[automation.kind]
  if (amount === 0) return m.right({ after })
  return unit === "days"
    ? m.wait_days({ count: amount, after })
    : m.wait_hours({ count: amount, after })
}
