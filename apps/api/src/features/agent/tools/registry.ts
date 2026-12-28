import { type AgentToolMeta, getAgentTool, isProcedure, RpcError } from "@openmers/contract"
import { maskContacts, redactSecrets } from "@openmers/core"
import { z } from "zod"
import type { ToolDef } from "../providers/types"
import { enforceDraft } from "./draft"
import { ignoredKeys } from "./ignoredKeys"
import type { Invoke } from "./invoke"
import { CUT_MARK, toolParameters, truncate } from "./schema"
import { captureUndo, readBefore, type UndoRecord } from "./undo"

export type { Invoke } from "./invoke"

export type AgentTool = {
  name: string
  path: string[]
  risk: AgentToolMeta["risk"]
  def: ToolDef
  /** Zod schema of the input, when the procedure takes one. */
  input?: unknown
}

export type ToolResult = {
  ok: boolean
  content: string
  summary: string
  /** Set for write calls: the reversal payload, or `null` when the call cannot be undone. */
  undo?: UndoRecord | null
}

/** Agent meta of a Hono RPC route, keyed by `POST /admin/...` (see `rpc/adminRoute.ts`). */
export type RouteToolMeta = { agentTool?: AgentToolMeta; input?: unknown }

/** Kebab route segments (`post-tags`) map back to the contract's camelCase (`postTags`) tool names. */
const camel = (segment: string) =>
  segment.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())

function toolOf(meta: AgentToolMeta, path: string[], input: unknown): AgentTool {
  const name = meta.name ?? path.join("_")
  const def: ToolDef = {
    type: "function",
    function: { name, description: meta.summary, parameters: toolParameters(input) },
  }
  return { name, path: ["admin", ...path], risk: meta.risk, def, input }
}

/**
 * Agent tools generated from the Admin contract (only procedures with `agentTool` meta, allow list)
 * and from the Hono RPC routes; a route replaces the contract tool of the same name.
 * Sorted by name so the list is identical on every request (prompt cache prefix, §8.2).
 */
export function agentTools(
  admin: object,
  routes: ReadonlyMap<string, RouteToolMeta> = new Map(),
): AgentTool[] {
  const out = new Map<string, AgentTool>()
  const walk = (node: object, path: string[]) => {
    if (isProcedure(node)) {
      const meta = getAgentTool(node)
      if (!meta) return
      const tool = toolOf(meta, path, node.inputSchema)
      out.set(tool.name, tool)
      return
    }
    for (const [key, child] of Object.entries(node)) {
      if (child && typeof child === "object") walk(child, [...path, key])
    }
  }
  walk(admin, [])
  for (const [key, meta] of routes) {
    if (!meta.agentTool) continue
    const tool = toolOf(meta.agentTool, key.split("/").slice(2).map(camel), meta.input)
    out.set(tool.name, tool)
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name))
}

function summarize(data: unknown): string {
  if (Array.isArray(data)) return `${data.length} rows`
  const items = (data as { items?: unknown } | null)?.items
  return Array.isArray(items) ? `${items.length} rows` : "ok"
}

const fail = (code: string, message: string): ToolResult => ({
  ok: false,
  content: JSON.stringify({ error: { code, message } }),
  summary: `error: ${code}`,
})

/** Validation errors name the failing fields so the model can correct its next call. */
type Issues = { issues?: { path?: unknown[]; message?: string }[] } | undefined
export function withIssues(error: { message: string; data?: unknown; cause?: unknown }): string {
  const issues = (error.data as Issues)?.issues ?? (error.cause as Issues)?.issues
  if (!Array.isArray(issues) || issues.length === 0) return error.message
  const lines = issues
    .slice(0, 10)
    .map((i) => `${(i.path ?? []).join(".") || "(root)"}: ${i.message}`)
  return `${error.message}: ${lines.join("; ")}`
}

/** Areas whose answers carry customers' e-mails and phones; the model service gets them masked. */
const CUSTOMER_AREAS = new Set([
  "backInStock",
  "blogComments",
  "carts",
  "companies",
  "customers",
  "documents",
  "fulfillments",
  "giftCards",
  "orders",
  "payments",
  "reports",
  "returns",
  "reviews",
])

/** What an app answered or showed may hold customers' contacts as well. */
const APP_OUTPUT = new Set([
  "storeApps_drafts_try",
  "storeApps_drafts_rehearse",
  "storeApps_drafts_look",
])

/**
 * One record is shown whole: updates replace the full set of translations, menu items or template text, so
 * a shortened read would be saved back as data loss.
 * shortcut: no size cap on a single record, page through long texts when one outgrows the context window.
 */
const resultData = (tool: AgentTool, data: unknown) => {
  const contacts = CUSTOMER_AREAS.has(tool.path[1] ?? "") || APP_OUTPUT.has(tool.name)
  const shown = contacts ? maskContacts(data) : data
  const whole = tool.path.at(-1) === "get" || tool.path[1] === "web"
  return whole ? shown : truncate(shown)
}

const isRisky = (risk: AgentTool["risk"]) => risk !== "read" && risk !== "write"

/**
 * Checks the arguments of a risky call before its approval card is shown: an admin must not be asked to
 * approve something that then fails. `null` = fine; otherwise the result the model can correct from.
 */
export async function invalidCall(tool: AgentTool, args: string): Promise<ToolResult | null> {
  let input: unknown
  try {
    input = args.trim() ? JSON.parse(args) : {}
  } catch {
    return fail("INVALID_INPUT", "arguments are not valid JSON")
  }
  if (!(tool.input instanceof z.ZodType)) return null
  const parsed = await tool.input.safeParseAsync(input)
  if (!parsed.success) {
    return fail("INVALID_INPUT", withIssues({ message: "invalid input", data: parsed.error }))
  }
  const ignored = await ignoredKeys(tool.input, input)
  return ignored ? fail("INVALID_INPUT", ignored) : null
}

/** Parses and executes one tool call; the caller has already decided whether the risk allows it. */
async function executeTool(
  tool: AgentTool,
  invoke: Invoke,
  args: string,
  canPublish: boolean,
): Promise<ToolResult> {
  let input: unknown
  try {
    input = args.trim() ? JSON.parse(args) : {}
  } catch {
    return fail("INVALID_INPUT", "arguments are not valid JSON")
  }
  if (tool.risk !== "read" && JSON.stringify(input).includes(CUT_MARK)) {
    return fail(
      "INVALID_INPUT",
      "the text is shortened; read the full record with its get tool first",
    )
  }
  const ignored = await ignoredKeys(tool.input, input)
  if (ignored) return fail("INVALID_INPUT", ignored)
  if (tool.risk === "write") {
    const guarded = enforceDraft(tool.name, input, canPublish)
    if ("error" in guarded)
      return fail(
        "FORBIDDEN",
        "needs agent:publish; ask an admin to publish by hand in the admin UI",
      )
    input = guarded.input
  }
  try {
    const before = tool.risk === "write" ? await readBefore(tool.name, invoke, input) : null
    const data = await invoke(tool.path, input)
    if (tool.risk !== "write") {
      return {
        ok: true,
        content: redactSecrets(JSON.stringify({ data: resultData(tool, data) })),
        summary: summarize(data),
      }
    }
    const undo = await captureUndo(tool.name, invoke, input, before, data)
    const summary = undo ? summarize(data) : `${summarize(data)} (not undoable)`
    return {
      ok: true,
      content: redactSecrets(JSON.stringify({ data: resultData(tool, data) })),
      summary,
      undo,
    }
  } catch (error) {
    if (error instanceof RpcError) return fail(error.code, withIssues(error))
    return fail("INTERNAL", "the tool failed")
  }
}

/**
 * Runs one tool call from the loop. Errors (403, 404, invalid input) become a tool result the model can
 * read, never a crash of the loop. Risky tools are parked before reaching this function; the guard here
 * keeps the model path unable to run them even if that check regresses.
 */
export async function runTool(
  tools: readonly AgentTool[],
  invoke: Invoke,
  name: string,
  args: string,
  canPublish = false,
): Promise<ToolResult> {
  const tool = tools.find((t) => t.name === name)
  if (!tool) return fail("UNKNOWN_TOOL", `no tool named ${name}`)
  if (isRisky(tool.risk)) throw new Error(`${name} needs user approval and cannot run in the loop`)
  return executeTool(tool, invoke, args, canPublish)
}

/** Runs an approved call; only the approve route uses this, with the approver's own context. */
export async function runApprovedTool(
  tools: readonly AgentTool[],
  invoke: Invoke,
  name: string,
  args: string,
  canPublish = false,
): Promise<ToolResult> {
  const tool = tools.find((t) => t.name === name)
  if (!tool) return fail("UNKNOWN_TOOL", `no tool named ${name}`)
  return executeTool(tool, invoke, args, canPublish)
}
