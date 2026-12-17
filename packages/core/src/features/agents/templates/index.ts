import type { AgentCategory, AgentTriggerKind } from "../types"
import { GROWTH_TEMPLATES } from "./growth"
import { OPERATIONS_TEMPLATES } from "./operations"
import { STOREFRONT_TEMPLATES } from "./storefront"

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

/** Built-in agent catalog (code-side; adding a template creates an `agents` row with its key). */
export const AGENT_TEMPLATES: readonly AgentTemplate[] = [
  ...STOREFRONT_TEMPLATES,
  ...OPERATIONS_TEMPLATES,
  ...GROWTH_TEMPLATES,
]

export function findAgentTemplate(key: string): AgentTemplate | undefined {
  return AGENT_TEMPLATES.find((template) => template.key === key)
}
