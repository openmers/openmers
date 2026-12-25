import { type AgentMessage, type AgentSession, type AgentToolCall, logError } from "@openmers/core"
import { stripAttachmentBlock } from "./attachment"
import { stripPageMarker } from "./pageContext"
import { openAiCompatibleProvider } from "./providers/openai-compatible"
import type { ChatMessage, Effort, LlmProvider } from "./providers/types"
import { UNDO_WINDOW_MS } from "./tools/undo"

/** What the API needs to run the agent; absent = agent not configured. */
export type AgentRuntime = {
  provider: LlmProvider
  effort: Effort
  /** Models selectable per session, default first; omitted = the provider's model only. */
  models?: string[]
  defaultModel?: string
  log?: (message: string, error: unknown) => void
  /**
   * Takes agent runs off the job path: a run lasts minutes, and order e-mails must not wait for it.
   * Omitted = the caller waits.
   */
  defer?: (work: () => Promise<unknown>) => void
}

/** Selectable models of a runtime; falls back to the provider's default model. */
export function runtimeModels(runtime: Pick<AgentRuntime, "provider" | "models">): string[] {
  return runtime.models?.length ? runtime.models : [runtime.provider.model]
}

/** Default model of a runtime; falls back to the provider's default model. */
export function runtimeDefaultModel(
  runtime: Pick<AgentRuntime, "provider" | "defaultModel">,
): string {
  return runtime.defaultModel ?? runtime.provider.model
}

/**
 * Built from env at startup; `undefined` unless both base URL and model are set. `privateLlm` reaches
 * a model the internet cannot (the Worker's `LLM` binding).
 */
export function agentRuntimeFromEnv(
  env: {
    OPENMERS_LLM_BASE_URL?: string
    OPENMERS_LLM_API_KEY?: string
    OPENMERS_LLM_MODEL?: string
    OPENMERS_LLM_REASONING_EFFORT: Effort
    AGENT_MODELS?: string
  },
  privateLlm?: { fetch: typeof fetch },
): AgentRuntime | undefined {
  if (!env.OPENMERS_LLM_BASE_URL || !env.OPENMERS_LLM_MODEL) return undefined
  const defaultModel = env.OPENMERS_LLM_MODEL
  const extra = (env.AGENT_MODELS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
  const models = [...new Set([defaultModel, ...extra])]
  return {
    provider: openAiCompatibleProvider({
      baseUrl: env.OPENMERS_LLM_BASE_URL,
      apiKey: env.OPENMERS_LLM_API_KEY,
      model: defaultModel,
      fetch: privateLlm && ((input, init) => privateLlm.fetch(input, init)),
    }),
    effort: env.OPENMERS_LLM_REASONING_EFFORT,
    models,
    defaultModel,
    log: logError,
  }
}

export function sessionView(s: AgentSession) {
  return {
    id: s.publicId,
    title: s.title,
    status: s.status,
    model: s.model,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  }
}

/** Parsed tool input for the approval card; only what the call already stored. */
function pendingInput(input: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(input) as unknown
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function userText(content: string | null): string | null {
  if (typeof content !== "string") return content
  const stripped = stripAttachmentBlock(stripPageMarker(content))
  if (!stripped.attachment) return stripped.text
  return `${stripped.text}\n\nattached: ${stripped.attachment}`
}

/** User and assistant turns for the chat; tool messages are shown through the tool call rows. */
export function transcriptView(
  messages: AgentMessage[],
  toolCalls: AgentToolCall[],
  now = Date.now(),
) {
  // A checkpoint is undoable while at least one write of that turn (or a later one) is reversable
  // and inside the undo window.
  const undoableFrom = (seq: number) =>
    toolCalls.some(
      (c) =>
        c.risk === "write" &&
        c.status === "done" &&
        c.undo !== null &&
        c.undoneAt === null &&
        now - c.createdAt <= UNDO_WINDOW_MS &&
        c.messageSeq >= seq,
    )
  type Turn = {
    seq: number
    role: "user" | "assistant"
    text: string | null
    reasoning: string | null
    undoable: boolean
  }
  const turns = messages.flatMap((m): Turn[] => {
    const c = m.content as ChatMessage
    if (c.role === "user") {
      return [
        {
          seq: m.seq,
          role: "user",
          text: userText(c.content),
          reasoning: null,
          undoable: undoableFrom(m.seq),
        },
      ]
    }
    if (c.role !== "assistant") return []
    return [
      {
        seq: m.seq,
        role: "assistant",
        text: c.content,
        reasoning: c.reasoning_content ?? null,
        undoable: false,
      },
    ]
  })
  const calls = toolCalls.map(
    ({ risk, undo: _undo, undoneAt: _undoneAt, createdAt: _createdAt, ...rest }) => {
      if (rest.status !== "pending_approval") return rest
      return { ...rest, risk, parsedInput: pendingInput(rest.input) }
    },
  )
  return { messages: turns, toolCalls: calls }
}
