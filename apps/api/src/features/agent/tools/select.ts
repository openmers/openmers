import { lastPageMarker } from "../pageContext"
import type { ChatMessage, ToolDef } from "../providers/types"
import type { AgentTool, ToolResult } from "./registry"
import { screenDef } from "./screen"
import { tasksDef } from "./tasks"

/** The one tool that is not a store operation: it loads the definitions of other tools. */
export const OPEN_TOOL = "tools_open"
/** A list this short (an agent with chosen tools) is sent whole. */
const SEND_ALL_UP_TO = 40
/** Some providers refuse more than 128 tools in a request. */
const MAX_SENT = 120
/** Loaded in every chat: the questions admins ask most need no extra step. */
const BASE = new Set([
  "customers_list",
  "orders_get",
  "orders_list",
  "products_get",
  "products_list",
  "reports_overview",
])

const areaOf = (tool: AgentTool) => tool.path[1] ?? tool.name

function byArea(tools: readonly AgentTool[]): Map<string, AgentTool[]> {
  const areas = new Map<string, AgentTool[]>()
  for (const tool of tools) {
    const list = areas.get(areaOf(tool))
    if (list) list.push(tool)
    else areas.set(areaOf(tool), [tool])
  }
  return areas
}

function openerDef(areas: ReadonlyMap<string, readonly AgentTool[]>): ToolDef {
  const index = [...areas].map(([area, list]) => `${area}: ${list.map((t) => t.name).join(", ")}`)
  return {
    type: "function",
    function: {
      name: OPEN_TOOL,
      description: [
        "Loads the tools of one or more store areas so you can call them in your next step. Only a few tools",
        "are loaded at first; everything listed here exists. Open the area you need before you say that",
        "something cannot be done. Areas and their tools:",
        ...index,
      ].join("\n"),
      parameters: {
        type: "object",
        properties: {
          areas: { type: "array", items: { type: "string", enum: [...areas.keys()] } },
        },
        required: ["areas"],
        additionalProperties: false,
      },
    },
  }
}

function requestedAreas(args: string): string[] {
  try {
    const areas = (JSON.parse(args) as { areas?: unknown } | null)?.areas
    return Array.isArray(areas) ? areas.filter((area) => typeof area === "string") : []
  } catch {
    return []
  }
}

const stem = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/s$/, "")

/** Areas of an admin page: `/settings/shipping/…` is `shippingMethods`, `/blog` also holds the posts. */
function pageAreas(path: string, areas: Iterable<string>): string[] {
  const segment = path.split(/[/?#]/).filter((part) => part && part !== "settings")[0]
  const page = stem(segment ?? "")
  if (!page) return []
  return [...areas].filter((area) => {
    const name = stem(area)
    return name.startsWith(page) || page.startsWith(name) || (page === "blog" && /^post/.test(name))
  })
}

/**
 * Tool definitions for the next model call. The whole contract is some 30,000 tokens and more tools than
 * some providers accept, so a chat starts with a few and grows by area: areas the model opened, areas whose
 * tools it has called and the area of the admin page. All of it is read from the stored messages, so a
 * later turn or an approval continues with the same tools. New areas go last to keep the cached prefix.
 */
export function toolsToSend(
  tools: readonly AgentTool[],
  history: readonly ChatMessage[],
): ToolDef[] {
  if (tools.length <= SEND_ALL_UP_TO) return tools.map((tool) => tool.def)
  const areas = byArea(tools)
  const areaByTool = new Map(tools.map((tool) => [tool.name, areaOf(tool)]))
  const opened = new Set<string>()
  const open = (area: string | undefined) => {
    if (area && areas.has(area)) opened.add(area)
  }
  for (const message of history) {
    if (message.role === "user") {
      const page = lastPageMarker(message.content)
      if (page) pageAreas(page, areas.keys()).forEach(open)
    }
    if (message.role !== "assistant") continue
    for (const { function: call } of message.tool_calls ?? []) {
      if (call.name === OPEN_TOOL) requestedAreas(call.arguments).forEach(open)
      else if (!BASE.has(call.name)) open(areaByTool.get(call.name))
    }
  }
  const base = tools.filter((tool) => BASE.has(tool.name)).map((tool) => tool.def)
  const extra = [...opened].map((area) => [
    ...(areas.get(area) ?? []).filter((tool) => !BASE.has(tool.name)).map((tool) => tool.def),
    ...(area === "storeApps" ? [tasksDef] : []),
  ])
  // The areas opened first are dropped when a long chat has opened too many.
  while (extra.length > 1 && base.length + extra.flat().length >= MAX_SENT) extra.shift()
  return [openerDef(areas), screenDef, ...base, ...extra.flat()]
}

/** Answer to `tools_open`; the definitions themselves arrive with the next request. */
export function openTools(tools: readonly AgentTool[], args: string): ToolResult {
  const areas = byArea(tools)
  const opened = requestedAreas(args).filter((area) => areas.has(area))
  if (opened.length === 0) {
    const message = `areas must name at least one of: ${[...areas.keys()].join(", ")}`
    return {
      ok: false,
      content: JSON.stringify({ error: { code: "INVALID_INPUT", message } }),
      summary: "error: INVALID_INPUT",
    }
  }
  return {
    ok: true,
    content: JSON.stringify({ data: { opened } }),
    summary: opened.join(", "),
  }
}
