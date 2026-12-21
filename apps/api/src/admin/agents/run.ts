import {
  type AgentRow,
  type AgentRun,
  appendAgentMessage,
  appendAgentNote,
  createAgentSession,
  findAgentSession,
  getAgentUsageSummary,
  listAgentMessages,
  lockAgentSession,
  type Platform,
  updateAgentRun,
} from "@openmers/core"
import { runLoop } from "../../features/agent/loop"
import type { ChatMessage } from "../../features/agent/providers/types"
import { type AgentRuntime, runtimeDefaultModel } from "../../features/agent/runtime"
import type { ApiContext } from "../../rpc/base"
import { agentToolList, invokerFor } from "../agent/support"

export const DAILY_LIMIT_MESSAGE = "Daily AI limit reached"

/** True when the channel's daily AI token limit is used up (same check as agent/send). */
export async function dailyLimitReached(platform: Platform, channelId: number): Promise<boolean> {
  const usage = await getAgentUsageSummary(platform, channelId, Date.now())
  return usage.limit > 0 && usage.used >= usage.limit
}

export type AgentRunView = {
  publicId: string
  trigger: AgentRun["trigger"]
  periodKey: string | null
  status: AgentRun["status"]
  sessionId: string | null
  summary: string | null
  startedAt: number
  finishedAt: number | null
}

export function runView(run: AgentRun): AgentRunView {
  return {
    publicId: run.publicId,
    trigger: run.trigger,
    periodKey: run.periodKey,
    status: run.status,
    sessionId: run.sessionPublicId,
    summary: run.summary,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
  }
}

function lastAssistantText(messages: readonly { content: unknown }[]): string | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const content = messages[i]?.content as ChatMessage | undefined
    if (content?.role !== "assistant") continue
    const text = content.content
    if (typeof text === "string" && text.trim()) return text.slice(0, 500)
  }
  return null
}

/** Ids of the event that started a run, as one data line; numeric (internal) ids are left out. */
export function eventLine(trigger?: { event: string; payload: Record<string, unknown> }): string {
  if (!trigger) return ""
  const ids = Object.fromEntries(
    Object.entries(trigger.payload).filter(([, value]) => typeof value === "string"),
  )
  return `\n\n[Trigger event: ${trigger.event} ${JSON.stringify(ids)}]`
}

/** Creates the run's session, sends the agent instructions and runs the loop with allowed tools only. */
export async function executeAgentRun(
  context: ApiContext,
  agent: AgentRow,
  run: AgentRun,
  runtime: AgentRuntime,
  trigger?: { event: string; payload: Record<string, unknown> },
): Promise<AgentRun> {
  const now = Date.now()
  const allowed = new Set(Array.isArray(agent.allowedTools) ? agent.allowedTools : [])
  const tools = agentToolList().filter((tool) => allowed.has(tool.name))
  const sessionPublicId = await createAgentSession(
    context.platform,
    {
      adminUserId: agent.createdBy,
      channelId: agent.channelId,
      title: `${agent.name}: agent run`.slice(0, 200),
      model: runtimeDefaultModel(runtime),
    },
    now,
  )
  const session = await findAgentSession(context.platform, {
    publicId: sessionPublicId,
    adminUserId: agent.createdBy,
  })
  if (!session) throw new Error("agent session could not be created")
  const held = { sessionId: session.id, token: crypto.randomUUID() }
  if (!(await lockAgentSession(context.platform, { id: session.id, token: held.token }, now))) {
    return (await updateAgentRun(context.platform, run.publicId, {
      status: "failed",
      summary: "session is already running",
      finishedAt: now,
    })) as AgentRun
  }
  await updateAgentRun(context.platform, run.publicId, {
    status: "running",
    sessionId: session.id,
  })
  await appendAgentMessage(
    context.platform,
    held,
    {
      role: "user",
      content: { role: "user", content: `${agent.instructions}${eventLine(trigger)}` },
    },
    now,
  )
  let reportedSummary: string | null | undefined
  const end = await runLoop(
    {
      platform: context.platform,
      provider: runtime.provider,
      tools,
      invoke: invokerFor(context),
      effort: runtime.effort,
      canPublish: context.admin?.permissions.has("agent:publish") ?? false,
      now: Date.now,
      log: runtime.log,
      onEnd: async (result) => {
        if (result === "awaiting_approval") return null
        const status = result === "error" ? "failed" : "done"
        const summary = lastAssistantText(await listAgentMessages(context.platform, session.id))
        reportedSummary = summary
        const header = `Agent run ${agent.name} finished: ${status}`
        const text = summary ? `${header}\n\n${summary}` : header
        await appendAgentNote(
          context.platform,
          session.id,
          { content: { role: "assistant", content: text } },
          Date.now(),
        )
        return {
          type: "run_report",
          runId: run.publicId,
          agentName: agent.name,
          status,
          summary,
        }
      },
    },
    held,
  )
  const messages = await listAgentMessages(context.platform, session.id)
  const status =
    end === "error" ? "failed" : end === "awaiting_approval" ? "awaiting_approval" : "done"
  const summary = reportedSummary === undefined ? lastAssistantText(messages) : reportedSummary
  const updated = await updateAgentRun(context.platform, run.publicId, {
    status,
    summary,
    finishedAt: Date.now(),
  })
  return updated ?? run
}
