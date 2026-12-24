import { m } from "../../paraglide/messages.js"
export type AgentCategory =
  | "Storefront"
  | "Content"
  | "Email"
  | "Growth"
  | "Operations"
  | "Reports"
  | "Research"
  | "Support"

export type AgentTriggerKind = "schedule" | "event" | "manual"

export type Agent = {
  publicId: string
  name: string
  category: AgentCategory
  source: "template" | "custom"
  templateKey: string | null
  triggerKind: AgentTriggerKind
  cron: string | null
  event: string | null
  instructions: string
  allowedTools: string[]
  enabled: boolean
  createdAt: number
  updatedAt: number
}

export type AgentRun = {
  publicId: string
  trigger: "manual" | "schedule" | "event"
  periodKey: string | null
  status: "running" | "done" | "failed" | "awaiting_approval"
  sessionId: string | null
  summary: string | null
  startedAt: number
  finishedAt: number | null
}

export type AgentTemplate = {
  key: string
  name: string
  category: AgentCategory
  description: string
  triggerKind: AgentTriggerKind
  cron: string | null
  event: string | null
  instructions: string
  allowedTools: string[]
}

export const AGENT_EVENT_TOPICS = ["order.placed", "stock.low", "cart.reminder"] as const

export const CATEGORY_LABELS: Record<AgentCategory, string> = {
  Storefront: m.storefront(),
  Content: m.content(),
  Email: m.email(),
  Growth: m.growth(),
  Operations: m.operations(),
  Reports: m.reports(),
  Research: m.research(),
  Support: m.support(),
}

export const AGENT_CATEGORIES = Object.keys(CATEGORY_LABELS) as AgentCategory[]

export const TRIGGER_LABELS: Record<AgentTriggerKind, string> = {
  manual: m.manual(),
  schedule: m.schedule(),
  event: m.event(),
}

export function triggerSummary(agent: {
  triggerKind: AgentTriggerKind
  cron: string | null
  event: string | null
}): string {
  if (agent.triggerKind === "schedule") return m.schedule_2({ cron: agent.cron ?? "—" })
  if (agent.triggerKind === "event") return m.event_2({ event: agent.event ?? "—" })
  return m.manual()
}
