import {
  type AgentRisk,
  appendAgentMessage,
  createAgentSession,
  findAgentSession,
  listAgentToolCalls,
  lockAgentSession,
  recordAgentToolCall,
  releaseAgentSession,
} from "@openmers/core"
import type { ApiContext } from "../rpc/base"

const PREFIX = "mcp_"

/** A call an outside agent asked for; approving it runs that call and nothing after it. */
export const isOutsideCall = (callId: string) => callId.startsWith(PREFIX)

export type Asking = { name: string; adminId: number }

/**
 * Puts a risky call in front of the admin who issued the key, as the same card our own agent shows.
 * It runs with that admin's rights once they approve it.
 */
export async function askApproval(
  context: ApiContext,
  who: Asking,
  call: { name: string; args: string; risk: AgentRisk; subject: string | null },
): Promise<{ approvalId: string; page: string }> {
  const p = context.platform
  const now = Date.now()
  const { adminId } = who
  const publicId = await createAgentSession(
    p,
    {
      adminUserId: adminId,
      channelId: context.ctx.channel.id,
      title: `${who.name}: ${call.name}`,
      model: null,
    },
    now,
  )
  const session = await findAgentSession(p, { publicId, adminUserId: adminId })
  if (!session) throw new Error("the approval chat was not saved")
  const held = { sessionId: session.id, token: crypto.randomUUID() }
  await lockAgentSession(p, { id: session.id, token: held.token }, now)
  const callId = `${PREFIX}${crypto.randomUUID()}`
  const text = `The outside agent using the API key "${who.name}" asks to run ${call.name}${call.subject ? ` on "${call.subject}"` : ""}.`
  await appendAgentMessage(p, held, { role: "user", content: { role: "user", content: text } }, now)
  const asked = {
    role: "assistant",
    content: null,
    tool_calls: [
      { id: callId, type: "function", function: { name: call.name, arguments: call.args } },
    ],
  }
  const messageSeq = await appendAgentMessage(p, held, { role: "assistant", content: asked }, now)
  await recordAgentToolCall(
    p,
    held,
    {
      messageSeq,
      callId,
      name: call.name,
      input: call.args,
      risk: call.risk,
      status: "pending_approval",
    },
    now,
  )
  await releaseAgentSession(
    p,
    { id: session.id, token: held.token, status: "awaiting_approval" },
    now,
  )
  return { approvalId: publicId, page: `${context.publicUrl ?? ""}/admin/s/${publicId}` }
}

/** How an approval ended; `null` for an id this key's admin does not have. */
export async function approvalStatus(context: ApiContext, who: Asking, approvalId: string) {
  const session = await findAgentSession(context.platform, {
    publicId: approvalId,
    adminUserId: who.adminId,
  })
  if (!session || session.channelId !== context.ctx.channel.id) return null
  const call = (await listAgentToolCalls(context.platform, session.id)).find((c) =>
    isOutsideCall(c.callId),
  )
  return call ? { tool: call.name, status: call.status, result: call.resultSummary } : null
}
