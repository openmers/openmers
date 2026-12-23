// Messages between the admin and the closed frame an app's page runs in. The frame has no origin of its
// own, so both sides check who sent a message by its window.

export type AppPage = { entry: string; modules: Record<string, string> }

export type ToFrame =
  /** With `look` the frame answers what the page shows, after pressing the named buttons. */
  | ({ type: "openmers:app:load"; look?: string[] } & AppPage)
  | { type: "openmers:app:result"; id: number; ok: true; output: unknown }
  | { type: "openmers:app:result"; id: number; ok: false; message: string }

export type FromFrame =
  | { type: "openmers:app:ready" }
  | { type: "openmers:app:run"; id: number; run: string; input: unknown }
  | { type: "openmers:app:error"; message: string }
  | { type: "openmers:app:seen"; text: string }

/** What came from the frame, or `null`: the app's own code can post anything. */
export function fromFrame(data: unknown): FromFrame | null {
  if (typeof data !== "object" || data === null) return null
  const message = data as Record<string, unknown>
  if (message.type === "openmers:app:ready") return { type: "openmers:app:ready" }
  if (message.type === "openmers:app:error" && typeof message.message === "string") {
    return { type: "openmers:app:error", message: message.message.slice(0, 1000) }
  }
  if (message.type === "openmers:app:seen" && typeof message.text === "string") {
    return { type: "openmers:app:seen", text: message.text.slice(0, 20_000) }
  }
  const { id, run, input } = message
  if (message.type === "openmers:app:run" && typeof id === "number" && typeof run === "string") {
    return { type: "openmers:app:run", id, run, input }
  }
  return null
}
