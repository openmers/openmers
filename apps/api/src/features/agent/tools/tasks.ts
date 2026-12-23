import { z } from "zod"
import type { ChatMessage, ToolDef } from "../providers/types"
import type { ToolResult } from "./registry"
import { toolParameters } from "./schema"

/** Not a store operation: the agent's list for a wish with several parts. The chat shows the last one. */
export const TASKS_TOOL = "tasks_set"

const tasksSchema = z.object({
  tasks: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        state: z.enum(["todo", "doing", "done", "skipped"]),
        /** What is missing or was not tried. */
        note: z.string().max(300).optional(),
      }),
    )
    .min(1)
    .max(20),
  /** Decided once for every part: names, wording, which app owns what. */
  decisions: z.array(z.string().max(300)).max(20).optional(),
})

export const tasksDef: ToolDef = {
  type: "function",
  function: {
    name: TASKS_TOOL,
    description:
      "Keep the list of parts of a big wish, shown to the admin. Send the whole list each time: before you start, and whenever a part is done. Put what is missing or untried in note, and choices that every part must follow in decisions.",
    parameters: toolParameters(tasksSchema),
  },
}

/** The list itself lives in the stored call; the model reads it back from the history. */
export function setTasks(args: string): ToolResult {
  let input: unknown
  try {
    input = JSON.parse(args)
  } catch {
    input = undefined
  }
  const parsed = tasksSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const message = `${issue?.path.join(".") || "(root)"}: ${issue?.message}`
    return {
      ok: false,
      content: JSON.stringify({ error: { code: "INVALID_INPUT", message } }),
      summary: "error: INVALID_INPUT",
    }
  }
  const left = parsed.data.tasks.filter(({ state }) => state === "todo" || state === "doing").length
  return { ok: true, content: JSON.stringify({ data: { left } }), summary: `${left} left` }
}

/** Writing an app takes many more steps than running the shop: write, try, look, repair. */
export const buildsApps = (history: readonly ChatMessage[]) =>
  history.some(
    (message) =>
      message.role === "assistant" &&
      message.tool_calls?.some(({ function: call }) => call.name.startsWith("storeApps_drafts_")),
  )
