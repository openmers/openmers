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

export const AGENT_CATEGORIES: AgentCategory[] = [
  "Storefront",
  "Content",
  "Email",
  "Growth",
  "Operations",
  "Reports",
  "Research",
  "Support",
]

export const TRIGGER_LABELS: Record<AgentTriggerKind, string> = {
  manual: "Manual",
  schedule: "Schedule",
  event: "Event",
}

export function triggerSummary(agent: {
  triggerKind: AgentTriggerKind
  cron: string | null
  event: string | null
}): string {
  if (agent.triggerKind === "schedule") return `Schedule (${agent.cron ?? "—"})`
  if (agent.triggerKind === "event") return `Event (${agent.event ?? "—"})`
  return "Manual"
}
