import type { Ctx } from "../../ctx"
import { DomainError, registerDomainStatus } from "../../errors"

export const AGENT_CATEGORIES = [
  "Storefront",
  "Content",
  "Email",
  "Growth",
  "Operations",
  "Reports",
  "Research",
  "Support",
] as const
export type AgentCategory = (typeof AGENT_CATEGORIES)[number]

export const AGENT_EVENT_TOPICS = ["order.placed", "stock.low", "cart.reminder"] as const
export type AgentEventTopic = (typeof AGENT_EVENT_TOPICS)[number]

export const AGENT_SOURCES = ["template", "custom"] as const
export type AgentSource = (typeof AGENT_SOURCES)[number]

export const AGENT_TRIGGER_KINDS = ["schedule", "event", "manual"] as const
export type AgentTriggerKind = (typeof AGENT_TRIGGER_KINDS)[number]

export const AGENTS_MAX_PER_CHANNEL = 30
export const AGENT_NAME_MAX = 120
export const AGENT_INSTRUCTIONS_MAX = 4000
export const AGENT_EVENT_MAX = 100
export const AGENT_ALLOWED_TOOLS_MAX = 100

export type Agent = {
  publicId: string
  name: string
  category: AgentCategory
  source: AgentSource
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

export type AgentCtx = Pick<Ctx, "platform" | "channel" | "actor" | "now"> &
  Partial<Pick<Ctx, "requestId">>

export type AgentErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "LIMIT_REACHED" | "FORBIDDEN"

const STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  LIMIT_REACHED: 409,
  FORBIDDEN: 403,
} as const satisfies Record<AgentErrorCode, number>
registerDomainStatus(STATUS)

export class AgentError extends DomainError<AgentErrorCode> {
  constructor(
    readonly code: AgentErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}
