import type { Ctx } from "../../ctx"
import { DomainError, registerDomainStatus } from "../../errors"

export const AGENT_MEMORY_KINDS = ["fact", "rule", "note"] as const
export type AgentMemoryKind = (typeof AGENT_MEMORY_KINDS)[number]

export const AGENT_MEMORY_MAX_PER_CHANNEL = 50
export const AGENT_MEMORY_MAX_CONTENT = 500

export type AgentMemory = {
  publicId: string
  kind: AgentMemoryKind
  content: string
  createdAt: number
  updatedAt: number
}

export type AgentMemoryCtx = Pick<Ctx, "platform" | "channel" | "actor" | "now">

export type AgentMemoryErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "LIMIT_REACHED" | "FORBIDDEN"

const STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  LIMIT_REACHED: 409,
  FORBIDDEN: 403,
} as const satisfies Record<AgentMemoryErrorCode, number>
registerDomainStatus(STATUS)

export class AgentMemoryError extends DomainError<AgentMemoryErrorCode> {
  constructor(
    readonly code: AgentMemoryErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export function normalizeMemoryContent(value: string): string {
  const content = value.trim()
  if (content.length < 1 || content.length > AGENT_MEMORY_MAX_CONTENT) {
    throw new AgentMemoryError(
      "INVALID_INPUT",
      `content must be 1-${AGENT_MEMORY_MAX_CONTENT} characters`,
    )
  }
  return content
}

export function normalizeMemoryKind(value: string): AgentMemoryKind {
  if (!(AGENT_MEMORY_KINDS as readonly string[]).includes(value)) {
    throw new AgentMemoryError(
      "INVALID_INPUT",
      `kind must be one of ${AGENT_MEMORY_KINDS.join(", ")}`,
    )
  }
  return value as AgentMemoryKind
}
