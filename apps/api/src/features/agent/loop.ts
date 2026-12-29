import {
  appendAgentMessage,
  findAgentSessionById,
  finishAgentToolCall,
  listAgentMemoriesByChannel,
  listAgentMessages,
  type Platform,
  recordAgentToolCall,
  releaseAgentSession,
  setAgentToolUndo,
} from "@openmers/core"
import { type AgentEvent, publish as busPublish } from "./bus"
import { answerOpenCalls } from "./history"
import { buildSystemPrompt } from "./prompt"
import type { ChatMessage, Effort, LlmEvent, LlmProvider } from "./providers/types"
import { importsPrices } from "./tools/draft"
import { readsNewHost } from "./tools/outside"
import {
  type AgentTool,
  type Invoke,
  invalidCall,
  runTool,
  type ToolResult,
} from "./tools/registry"
import { openScreen, SCREEN_TOOL } from "./tools/screen"
import { OPEN_TOOL, openTools, toolsToSend } from "./tools/select"
import { setTasks, TASKS_TOOL, worksLong } from "./tools/tasks"

/** Two of them are for loading tools (`tools/select.ts`). */
export const MAX_STEPS = 10
export const MAX_TOOL_CALLS = 12
/** Once the chat turned to the small apps. */
const BUILD_STEPS = 60
const BUILD_TOOL_CALLS = 80

/** Stored as the agent's own message, so the chat and a run's summary both show why it stopped. */
export const STEP_LIMIT_NOTICE =
  "I stopped because I reached the limit of steps for one turn, so this may be unfinished. Ask me to continue and I will go on from here."
export const TRUNCATED_NOTICE =
  "My reply was cut off because it got too long, so it is incomplete. Ask me to continue, or split the task into smaller parts."

export type LoopDeps = {
  platform: Pick<Platform, "atomic" | "batch" | "db">
  provider: LlmProvider
  tools: readonly AgentTool[]
  invoke: Invoke
  effort: Effort
  /** Whether the actor holds `agent:publish` (publishing/activating drafts). */
  canPublish?: boolean
  now: () => number
  maxSteps?: number
  maxToolCalls?: number
  publish?: (sessionId: number, event: AgentEvent) => void
  /** Runs before `done`; a returned event is emitted after the lock is released and before `done`. */
  onEnd?: (status: LoopEnd) => Promise<AgentEvent | null>
  log?: (message: string, error: unknown) => void
}

export type Held = { sessionId: number; token: string }

export type LoopEnd = "idle" | "error" | "awaiting_approval"

const limitReached: ToolResult = {
  ok: false,
  content: JSON.stringify({
    error: { code: "LIMIT_EXCEEDED", message: "tool call limit for this turn" },
  }),
  summary: "error: LIMIT_EXCEEDED",
}

export const STUCK_NOTICE =
  "I stopped because I kept repeating the same step. Start a new chat, or tell me the next part in other words."

/** A model that is stuck sends one call over and over; from the third on it is told so instead. */
const MAX_SAME = 2
const repeated: ToolResult = {
  ok: false,
  content: JSON.stringify({
    error: {
      code: "REPEATED",
      message:
        "you just made this same call; it changes nothing. Go on with the next part, or finish",
    },
  }),
  summary: "error: REPEATED",
}

/**
 * One turn of the agent (§8.1), run after the caller won the session lock and stored the user message.
 * Every model reply and tool result is persisted before the next step; the LLM call is never inside
 * `atomic()`. Destructive, money and external calls are parked for an approval card and are not run.
 * Always releases the lock and ends with a `done` event.
 */
export async function runLoop(deps: LoopDeps, held: Held): Promise<LoopEnd> {
  const p = deps.platform
  const emit = (event: AgentEvent) => (deps.publish ?? busPublish)(held.sessionId, event)
  let maxSteps = deps.maxSteps ?? MAX_STEPS
  let maxToolCalls = deps.maxToolCalls ?? MAX_TOOL_CALLS
  let status: LoopEnd = "idle"
  let calls = 0
  let previous = ""
  let same = 0
  let stuck = 0
  let notice: string | null = STEP_LIMIT_NOTICE
  try {
    const session = await findAgentSessionById(p, held.sessionId)
    const memories = session ? await listAgentMemoriesByChannel(p, session.channelId) : []
    const system = buildSystemPrompt(memories)
    for (let step = 0; step < maxSteps && calls <= maxToolCalls; step += 1) {
      const history = answerOpenCalls(
        (await listAgentMessages(p, held.sessionId)).map((m) => m.content as ChatMessage),
      )
      if (worksLong(history)) {
        maxSteps = deps.maxSteps ?? BUILD_STEPS
        maxToolCalls = deps.maxToolCalls ?? BUILD_TOOL_CALLS
      }
      let done: Extract<LlmEvent, { type: "done" }> | undefined
      for await (const event of deps.provider.stream({
        system,
        messages: history,
        tools: toolsToSend(deps.tools, history),
        effort: deps.effort,
        model: session?.model ?? deps.provider.model,
      })) {
        if (event.type === "done") done = event
        else emit(event)
      }
      if (!done) throw new Error("the model stream ended without a message")
      const message = done.message
      if (done.truncated) {
        // A provider refuses a history message with neither text nor calls: a cut-off with no text is
        // told by the notice alone.
        if (message.content) {
          await appendAgentMessage(
            p,
            held,
            { role: "assistant", content: message, usage: done.usage },
            deps.now(),
          )
        }
        notice = TRUNCATED_NOTICE
        break
      }
      const seq = await appendAgentMessage(
        p,
        held,
        { role: "assistant", content: message, usage: done.usage },
        deps.now(),
      )
      emit({ type: "step" })
      if (!message.tool_calls?.length) {
        notice = null
        break
      }

      let pending = false
      for (const call of message.tool_calls) {
        calls += 1
        const { name, arguments: args } = call.function
        same = previous === `${name} ${args}` ? same + 1 : 1
        previous = `${name} ${args}`
        if (same > MAX_SAME) stuck += 1
        const tool = deps.tools.find((t) => t.name === name)
        const risk = importsPrices(name, args)
          ? "destructive"
          : tool && (await readsNewHost(p, name, args, history))
            ? "external"
            : (tool?.risk ?? "read")
        const risky = risk === "destructive" || risk === "money" || risk === "external"
        const invalid = tool && risky ? await invalidCall(tool, args) : null
        const needsApproval = risky && !invalid
        await recordAgentToolCall(
          p,
          held,
          {
            messageSeq: seq,
            callId: call.id,
            name,
            input: args,
            risk,
            status: needsApproval ? "pending_approval" : "running",
          },
          deps.now(),
        )
        emit({ type: "step" })
        // No invoke and no tool message yet: the approve route finishes this call with the card's user.
        if (needsApproval) {
          pending = true
          continue
        }
        // Every call gets a result, even over the cap: the next request needs one per tool call id.
        const result =
          invalid ??
          (calls > maxToolCalls
            ? limitReached
            : same > MAX_SAME
              ? repeated
              : name === OPEN_TOOL
                ? openTools(deps.tools, args)
                : name === TASKS_TOOL
                  ? setTasks(args)
                  : name === SCREEN_TOOL
                    ? openScreen(args)
                    : await runTool(deps.tools, deps.invoke, name, args, deps.canPublish ?? false))
        await finishAgentToolCall(
          p,
          held,
          { callId: call.id, status: result.ok ? "done" : "failed", resultSummary: result.summary },
          deps.now(),
        )
        if (result.ok && result.undo !== undefined) {
          await setAgentToolUndo(p, held, { callId: call.id, undo: result.undo }, deps.now())
        }
        const content = { role: "tool", tool_call_id: call.id, content: result.content }
        await appendAgentMessage(p, held, { role: "tool", content }, deps.now())
        emit({ type: "step" })
      }
      if (stuck > 1 && !pending) {
        notice = STUCK_NOTICE
        break
      }
      if (pending) {
        status = "awaiting_approval"
        notice = null
        break
      }
    }
    if (notice) {
      const content = { role: "assistant", content: notice }
      await appendAgentMessage(p, held, { role: "assistant", content }, deps.now())
      emit({ type: "step" })
    }
  } catch (error) {
    status = "error"
    deps.log?.("agent loop failed", error)
  } finally {
    let finalEvent: AgentEvent | null = null
    try {
      finalEvent = (await deps.onEnd?.(status)) ?? null
    } catch (error) {
      deps.log?.("agent loop finish hook failed", error)
    }
    await releaseAgentSession(p, { id: held.sessionId, token: held.token, status }, deps.now())
    if (finalEvent) emit(finalEvent)
    emit({ type: "done", status })
  }
  return status
}
