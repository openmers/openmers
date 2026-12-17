import { admin, getAgentTool, isProcedure } from "@openmers/contract"

function collect(node: unknown, path: string[] = []): string[] {
  if (isProcedure(node)) {
    const meta = getAgentTool(node)
    return meta ? [meta.name ?? path.join("_")] : []
  }
  if (!node || typeof node !== "object") return []
  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) =>
    collect(value, [...path, key]),
  )
}

/** Every contract procedure exposed to the agent, sorted by name for the allowed-tools picker. */
export const AGENT_TOOL_OPTIONS = [...new Set(collect(admin))].sort((a, b) => a.localeCompare(b))
