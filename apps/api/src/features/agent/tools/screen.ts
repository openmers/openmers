import { ADMIN_SCREENS, isAdminScreen } from "@openmers/contract/adminScreens"
import type { ToolDef } from "../providers/types"
import type { ToolResult } from "./registry"

/** Not a store operation: the chat in the admin's browser sees this call and shows the page beside it. */
export const SCREEN_TOOL = "admin_open"

/** Without it the model describes buttons it made up. */
const UNSEEN =
  "You do not see this page. Name a button or field only if the page list or a guide mentions it."

const screens = Object.entries(ADMIN_SCREENS)
  .map(([path, about]) => (about ? `${path} (${about})` : path))
  .join(", ")

export const screenDef: ToolDef = {
  type: "function",
  function: {
    name: SCREEN_TOOL,
    description: `Opens a page of the admin beside the chat. These are all pages; put a real id or code where a part starts with $: ${screens}`,
    parameters: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
      additionalProperties: false,
    },
  },
}

export function openScreen(args: string): ToolResult {
  let path: unknown
  try {
    path = (JSON.parse(args) as { path?: unknown } | null)?.path
  } catch {
    path = undefined
  }
  if (typeof path !== "string" || !isAdminScreen(path)) {
    const message = "no such page; take one from the list and put real ids in it"
    return {
      ok: false,
      content: JSON.stringify({ error: { code: "INVALID_INPUT", message } }),
      summary: "error: INVALID_INPUT",
    }
  }
  const data = { opened: path, note: UNSEEN }
  return { ok: true, content: JSON.stringify({ data }), summary: path }
}
