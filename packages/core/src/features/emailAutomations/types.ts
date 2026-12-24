import type { emailAutomationKinds } from "@openmers/db"

export type AutomationKind = (typeof emailAutomationKinds)[number]

/** A year; longer waits are a mistake. */
export const AUTOMATION_DELAY_MAX_HOURS = 8_760

export const DEFAULT_DELAY_HOURS: Record<AutomationKind, number> = {
  welcome: 1,
  first_order: 24,
  second_order: 14 * 24,
  win_back: 60 * 24,
}

export type AutomationView = {
  kind: AutomationKind
  enabled: boolean
  /** How long after the customer's step it goes out. */
  delayHours: number
  subject: string
  body: string
  sentCount: number
}
