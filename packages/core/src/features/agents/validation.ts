import { isValidCronField } from "../../lib/cron"
import { isKnownAgentTool } from "./toolNames"
import {
  AGENT_ALLOWED_TOOLS_MAX,
  AGENT_CATEGORIES,
  AGENT_EVENT_MAX,
  AGENT_EVENT_TOPICS,
  AGENT_INSTRUCTIONS_MAX,
  AGENT_NAME_MAX,
  AGENT_SOURCES,
  AGENT_TRIGGER_KINDS,
  type AgentCategory,
  AgentError,
  type AgentSource,
  type AgentTriggerKind,
} from "./types"

const CRON_FIELDS = 5
const CRON_FIELD = /^[0-9*/,-]+$/
const EVENT_PATTERN = /^[a-zA-Z0-9_.:-]+$/

export function normalizeAgentName(value: string): string {
  const name = value.trim()
  if (name.length < 1 || name.length > AGENT_NAME_MAX) {
    throw new AgentError("INVALID_INPUT", `name must be 1-${AGENT_NAME_MAX} characters`)
  }
  return name
}

export function normalizeAgentCategory(value: string): AgentCategory {
  if (!(AGENT_CATEGORIES as readonly string[]).includes(value)) {
    throw new AgentError("INVALID_INPUT", `category must be one of ${AGENT_CATEGORIES.join(", ")}`)
  }
  return value as AgentCategory
}

export function normalizeAgentSource(value: string): AgentSource {
  if (!(AGENT_SOURCES as readonly string[]).includes(value)) {
    throw new AgentError("INVALID_INPUT", `source must be one of ${AGENT_SOURCES.join(", ")}`)
  }
  return value as AgentSource
}

export function normalizeAgentTriggerKind(value: string): AgentTriggerKind {
  if (!(AGENT_TRIGGER_KINDS as readonly string[]).includes(value)) {
    throw new AgentError(
      "INVALID_INPUT",
      `triggerKind must be one of ${AGENT_TRIGGER_KINDS.join(", ")}`,
    )
  }
  return value as AgentTriggerKind
}

export function normalizeAgentCron(value: string): string {
  const fields = value.trim().split(/\s+/).filter(Boolean)
  if (fields.length !== CRON_FIELDS) {
    throw new AgentError("INVALID_INPUT", "cron must have exactly 5 fields")
  }
  for (const [index, field] of fields.entries()) {
    if (!CRON_FIELD.test(field) || !isValidCronField(field, index)) {
      throw new AgentError("INVALID_INPUT", `invalid cron field: ${field}`)
    }
  }
  return fields.join(" ")
}

export function normalizeAgentEvent(value: string): string {
  const event = value.trim()
  if (event.length < 1 || event.length > AGENT_EVENT_MAX || !EVENT_PATTERN.test(event)) {
    throw new AgentError("INVALID_INPUT", "event must be a valid event name")
  }
  return event
}

export function normalizeAgentInstructions(value: string): string {
  const instructions = value.trim()
  if (instructions.length < 1 || instructions.length > AGENT_INSTRUCTIONS_MAX) {
    throw new AgentError(
      "INVALID_INPUT",
      `instructions must be 1-${AGENT_INSTRUCTIONS_MAX} characters`,
    )
  }
  return instructions
}

export function normalizeAllowedTools(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new AgentError("INVALID_INPUT", "allowedTools must be an array of tool names")
  }
  const tools: string[] = []
  for (const item of value) {
    if (typeof item !== "string") {
      throw new AgentError("INVALID_INPUT", "allowedTools must be an array of tool names")
    }
    const name = item.trim()
    if (!isKnownAgentTool(name)) {
      throw new AgentError("INVALID_INPUT", `unknown agent tool: ${name}`)
    }
    if (!tools.includes(name)) tools.push(name)
  }
  if (tools.length > AGENT_ALLOWED_TOOLS_MAX) {
    throw new AgentError(
      "INVALID_INPUT",
      `at most ${AGENT_ALLOWED_TOOLS_MAX} allowed tools are permitted`,
    )
  }
  return tools
}

export function normalizeEnabled(value: unknown): boolean {
  if (typeof value !== "boolean") {
    throw new AgentError("INVALID_INPUT", "enabled must be a boolean")
  }
  return value
}

export function normalizeTriggerFields(input: {
  triggerKind: string
  cron?: string | null
  event?: string | null
}): { triggerKind: AgentTriggerKind; cron: string | null; event: string | null } {
  const triggerKind = normalizeAgentTriggerKind(input.triggerKind)
  if (triggerKind === "schedule") {
    if (typeof input.cron !== "string" || input.cron.trim() === "") {
      throw new AgentError("INVALID_INPUT", "schedule agents require a cron expression")
    }
    return { triggerKind, cron: normalizeAgentCron(input.cron), event: null }
  }
  if (triggerKind === "event") {
    if (typeof input.event !== "string" || input.event.trim() === "") {
      throw new AgentError("INVALID_INPUT", "event agents require an event name")
    }
    const event = normalizeAgentEvent(input.event)
    if (!(AGENT_EVENT_TOPICS as readonly string[]).includes(event)) {
      throw new AgentError("INVALID_INPUT", `event must be one of ${AGENT_EVENT_TOPICS.join(", ")}`)
    }
    return { triggerKind, cron: null, event }
  }
  return { triggerKind, cron: null, event: null }
}
