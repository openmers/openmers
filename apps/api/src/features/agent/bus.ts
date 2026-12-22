import type { agentEventSchema } from "@openmers/contract"
import type { z } from "zod"

export type AgentEvent = z.infer<typeof agentEventSchema>

type Listener = (event: AgentEvent) => void

// In-process fan-out: a browser must reach the process running the loop. On Workers one Durable Object per
// session sees to that (`worker/agentRoom.ts`).
// shortcut: with several Node processes a browser sees only the end of the turn; needs pub/sub then.
const listeners = new Map<number, Set<Listener>>()

export function publish(sessionId: number, event: AgentEvent): void {
  for (const listener of listeners.get(sessionId) ?? []) listener(event)
}

/**
 * Live events of one session until `done` or abort. Listens from the moment it is called (not from the
 * first `next()`), so a caller can subscribe first and then check whether a loop is still running.
 */
export function subscribe(
  sessionId: number,
  signal?: AbortSignal,
): { events: AsyncGenerator<AgentEvent>; stop: () => void } {
  const queue: AgentEvent[] = []
  let wake: (() => void) | undefined
  const listener: Listener = (event) => {
    queue.push(event)
    wake?.()
  }
  const set = listeners.get(sessionId) ?? new Set()
  listeners.set(sessionId, set.add(listener))
  const onAbort = () => wake?.()
  signal?.addEventListener("abort", onAbort)
  const stop = () => {
    signal?.removeEventListener("abort", onAbort)
    set.delete(listener)
    if (set.size === 0) listeners.delete(sessionId)
  }
  async function* events() {
    try {
      while (!signal?.aborted) {
        const event = queue.shift()
        if (!event) {
          await new Promise<void>((resolve) => {
            wake = resolve
          })
          continue
        }
        yield event
        if (event.type === "done") return
      }
    } finally {
      stop()
    }
  }
  return { events: events(), stop }
}
