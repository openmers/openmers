import { contract, RpcError } from "@openmers/contract"
import { findAgentRowBySessionId, findAgentSession } from "@openmers/core"
import { type Held, runLoop } from "../../features/agent/loop"
import type { AgentRuntime } from "../../features/agent/runtime"
import { type AgentTool, agentTools, type Invoke } from "../../features/agent/tools/registry"
import { rpcAdminRoutes, rpcInvoker } from "../../rpc"
import type { ApiContext } from "../../rpc/base"

let tools: AgentTool[] | undefined

/** Built on first use: the RPC app registers these agent routes, so its route list is not ready at import. */
export function agentToolList(): AgentTool[] {
  tools ??= agentTools(contract.admin, rpcAdminRoutes)
  return tools
}

export function adminId(context: ApiContext): number {
  if (!context.admin) throw new RpcError("UNAUTHENTICATED")
  return context.admin.id
}

export async function ownSession(context: ApiContext, publicId: string) {
  const session = await findAgentSession(context.platform, {
    publicId,
    adminUserId: adminId(context),
  })
  // A session from another channel reads as missing, like another admin's.
  if (!session || session.channelId !== context.ctx.channel.id) throw new RpcError("NOT_FOUND")
  return session
}

/** An agent run's session keeps that agent's allowed tools after an approval, as in the run itself. */
export async function sessionToolList(
  context: ApiContext,
  sessionId: number,
): Promise<AgentTool[]> {
  const agent = await findAgentRowBySessionId(context.platform, sessionId)
  if (!agent) return agentToolList()
  const allowed = new Set(Array.isArray(agent.allowedTools) ? agent.allowedTools : [])
  return agentToolList().filter((tool) => allowed.has(tool.name))
}

/**
 * Tool calls go through the Hono RPC app with the sender's own request context, so the route guard
 * re-checks the session and the route's permission on every call (§1). Response headers of these
 * background calls are dropped.
 */
export function invokerFor(context: ApiContext): Invoke {
  return rpcInvoker(context)
}

/** Starts one turn in the background; the caller has already won the session lock. */
export function startLoop(
  context: ApiContext,
  held: Held,
  agent: AgentRuntime,
  tools: AgentTool[] = agentToolList(),
): void {
  // The loop outlives this request: the browser follows it via `events` and reloads with `sessions.get`.
  // shortcut: runs in this process; a crash leaves the session locked until the stale timeout, resume from
  // the job queue comes with write tools.
  const turn = runLoop(
    {
      platform: context.platform,
      provider: agent.provider,
      tools,
      invoke: invokerFor(context),
      effort: agent.effort,
      canPublish: context.admin?.permissions.has("agent:publish") ?? false,
      now: Date.now,
      log: agent.log,
    },
    held,
  )
  context.keepAlive?.(turn)
}
