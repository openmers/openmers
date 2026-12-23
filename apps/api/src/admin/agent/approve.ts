import { RpcError } from "@openmers/contract"
import {
  appendAgentMessage,
  decideAgentToolCall,
  finishAgentToolCall,
  listAgentToolCalls,
  lockAgentSession,
  releaseAgentSession,
} from "@openmers/core"
import { publish } from "../../features/agent/bus"
import { runApprovedTool } from "../../features/agent/tools/registry"
import { isOutsideCall } from "../../mcp/approvals"
import type { ApiContext } from "../../rpc/base"
import { invokerFor, ownSession, sessionToolList, startLoop } from "./support"

/**
 * Approves or rejects one parked call. The status flips conditionally so a double click cannot run the
 * tool twice; an approved call runs through the real procedure with the approver's own context.
 */
export async function approve(
  context: ApiContext,
  input: { sessionId: string; callId: string; decision: "approve" | "reject" },
): Promise<{ ok: true }> {
  const agent = context.agent
  if (!agent) throw new RpcError("CONFLICT", { message: "agent is not configured" })
  const session = await ownSession(context, input.sessionId)
  const now = Date.now()
  const held = { sessionId: session.id, token: crypto.randomUUID() }
  if (!(await lockAgentSession(context.platform, { id: session.id, token: held.token }, now))) {
    throw new RpcError("CONFLICT", { message: "the agent is already working in this session" })
  }
  const fallback =
    session.status === "error" ? "error" : session.status === "idle" ? "idle" : "awaiting_approval"
  let resumed = false
  try {
    const call = (await listAgentToolCalls(context.platform, session.id)).find(
      (c) => c.callId === input.callId,
    )
    if (call?.status !== "pending_approval") {
      throw new RpcError("CONFLICT", { message: "this call is not waiting for approval" })
    }
    const decided = await decideAgentToolCall(
      context.platform,
      { sessionId: session.id, callId: call.callId, decision: input.decision },
      now,
    )
    if (!decided) {
      throw new RpcError("CONFLICT", { message: "this call is not waiting for approval" })
    }
    // A tool outside the run agent's list fails as unknown instead of running.
    const tools = await sessionToolList(context, session.id)
    let content: unknown
    if (input.decision === "approve") {
      const result = await runApprovedTool(
        tools,
        invokerFor(context),
        call.name,
        call.input,
        context.admin?.permissions.has("agent:publish") ?? false,
      )
      await finishAgentToolCall(
        context.platform,
        held,
        {
          callId: call.callId,
          status: result.ok ? "done" : "failed",
          resultSummary: result.summary,
        },
        now,
      )
      content = result.content
    } else {
      content = JSON.stringify({
        error: { code: "REJECTED", message: "the user rejected this action" },
      })
    }
    await appendAgentMessage(
      context.platform,
      held,
      { role: "tool", content: { role: "tool", tool_call_id: call.callId, content } },
      now,
    )
    const pendingLeft = (await listAgentToolCalls(context.platform, session.id)).some(
      (c) => c.status === "pending_approval",
    )
    if (pendingLeft) {
      await releaseAgentSession(
        context.platform,
        { id: session.id, token: held.token, status: "awaiting_approval" },
        now,
      )
    } else if (isOutsideCall(call.callId)) {
      // The words in this chat came from another agent: they must not steer ours with this admin's rights.
      await releaseAgentSession(
        context.platform,
        { id: session.id, token: held.token, status: "idle" },
        now,
      )
      publish(session.id, { type: "done", status: "idle" })
    } else {
      resumed = true
      startLoop(context, held, agent, tools)
    }
  } catch (error) {
    if (!resumed) {
      await releaseAgentSession(
        context.platform,
        { id: session.id, token: held.token, status: fallback },
        Date.now(),
      ).catch(() => {})
    }
    throw error
  }
  return { ok: true as const }
}
