import { agentToolList } from "../admin/agent/support"
import { importsPrices } from "../features/agent/tools/draft"
import {
  type AgentTool,
  invalidCall,
  runTool,
  type ToolResult,
} from "../features/agent/tools/registry"
import { rpcAdminRoutes, rpcInvoker } from "../rpc"
import { type apiKeyActor, keyMayUse } from "../rpc/adminGuard"
import type { ApiContext } from "../rpc/base"
import { approvalStatus, askApproval } from "./approvals"

type Key = Awaited<ReturnType<typeof apiKeyActor>>

const STATUS_TOOL = {
  name: "approval_status",
  description: "Tells whether a person approved a call that had to wait, and how it ended.",
  inputSchema: {
    type: "object",
    properties: { approvalId: { type: "string" } },
    required: ["approvalId"],
  },
  annotations: { readOnlyHint: true },
}

/** What this key may call. Reading the web is left out: an outside agent has its own way to do that. */
export function toolsOf(key: Key): AgentTool[] {
  return agentToolList().filter((tool) => {
    const access = rpcAdminRoutes.get(`POST /${tool.path.join("/")}`)?.access
    return (
      access !== undefined && tool.path[1] !== "web" && keyMayUse(key.actor.permissions, access)
    )
  })
}

const waits = (risk: AgentTool["risk"]) => risk !== "read" && risk !== "write"

export function listTools(key: Key) {
  const tools = toolsOf(key).map((tool) => ({
    name: tool.name,
    description: waits(tool.risk)
      ? `${tool.def.function.description} Waits for a person's approval.`
      : tool.def.function.description,
    inputSchema: tool.def.function.parameters,
    annotations: {
      readOnlyHint: tool.risk === "read",
      destructiveHint: tool.risk === "destructive" || tool.risk === "money",
      openWorldHint: tool.risk === "external",
    },
  }))
  return { tools: [...tools, STATUS_TOOL] }
}

const said = (value: unknown, isError = false) => ({
  content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }],
  isError,
})
const answer = (result: ToolResult) => said(result.content, !result.ok)
const refuse = (code: string, message: string) => said({ error: { code, message } }, true)

/** What people call the record a call is about, read with the key's own rights: an id alone says nothing on a card. */
async function subjectOf(
  context: ApiContext,
  tools: AgentTool[],
  name: string,
  input: unknown,
): Promise<string | null> {
  const reader = `${name.slice(0, name.lastIndexOf("_"))}_get`
  const { id, publicId } = (input ?? {}) as { id?: unknown; publicId?: unknown }
  if (id === undefined && publicId === undefined) return null
  const found = await runTool(tools, rpcInvoker(context), reader, JSON.stringify({ id, publicId }))
  if (!found.ok) return null
  const { data } = JSON.parse(found.content)
  const label = data?.name ?? data?.title ?? data?.number ?? data?.translations?.[0]?.name
  return typeof label === "string" ? label.slice(0, 120) : null
}

/** Runs one call under the key's own permissions; `null` = the key has no such tool. */
export async function callTool(context: ApiContext, key: Key, name: string, input: unknown) {
  const who = { name: key.name, adminId: key.apiKey.createdByAdminId }
  if (name === STATUS_TOOL.name) {
    const id = (input as { approvalId?: unknown } | undefined)?.approvalId
    const found = typeof id === "string" ? await approvalStatus(context, who, id) : null
    return found ? said({ data: found }) : refuse("NOT_FOUND", "no such approval")
  }
  const tools = toolsOf(key)
  const tool = tools.find((t) => t.name === name)
  if (!tool) return null
  const args = JSON.stringify(input ?? {})
  const risk = importsPrices(name, args) ? "destructive" : tool.risk
  if (!waits(risk)) {
    const canPublish = key.actor.permissions.has("agent:publish")
    return answer(await runTool(tools, rpcInvoker(context), name, args, canPublish))
  }
  const invalid = await invalidCall(tool, args)
  if (invalid) return answer(invalid)
  // The card lives in the agent chat, which is closed while no model is set up.
  if (!context.agent) {
    return refuse("FORBIDDEN", "a person has to do this in the admin; this shop has no agent chat")
  }
  const subject = await subjectOf(context, tools, name, input)
  const { approvalId, page } = await askApproval(context, who, { name, args, risk, subject })
  const message = `Not done yet. The admin who made this API key has to approve it at ${page}.`
  return said({ data: { status: "pending_approval", approvalId, message } })
}
