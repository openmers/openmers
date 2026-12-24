import type { rpc } from "../../lib/api"

export type Automation = Awaited<ReturnType<typeof rpc.admin.automations.list>>["items"][number]

/** What each automatic e-mail is called, who gets it and what its wait is counted from. */
export const AUTOMATION_KINDS: Record<
  Automation["kind"],
  { name: string; description: string; after: string; unit: "hours" | "days" }
> = {
  welcome: {
    name: "Welcome new subscribers",
    description: "To customers who say yes to marketing e-mail for the first time.",
    after: "after they subscribe",
    unit: "hours",
  },
  first_order: {
    name: "Thank customers for their first order",
    description: "To customers who placed and paid their first order.",
    after: "after the first order",
    unit: "hours",
  },
  second_order: {
    name: "Invite customers to a second order",
    description: "To customers who still have only one order.",
    after: "after the first order",
    unit: "days",
  },
  win_back: {
    name: "Win customers back",
    description: "To customers who have not ordered again for a long time.",
    after: "after the last order",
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
  if (amount === 0) return `Right ${after}`
  return `${amount} ${amount === 1 ? unit.slice(0, -1) : unit} ${after}`
}
