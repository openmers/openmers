import { findAgentSession } from "@openmers/core"
import type { Context } from "hono"
import { streamSSE } from "hono/streaming"
import { publish, subscribe } from "../../features/agent/bus"
import type { RpcEnv } from "../../rpc/context"

/** A turn that runs elsewhere (an agent run in a job) is noticed at its end by asking the database. */
const CHECK_MS = 5_000

type Session = { id: number; publicId: string; adminUserId: number }

/**
 * Live loop events of one session as SSE (`data:` = one JSON event); ends with `done`, immediately if no
 * loop is running. The stream stops when the client disconnects.
 */
export function streamEvents(c: Context<RpcEnv>, session: Session): Response {
  const abort = new AbortController()
  const live = subscribe(session.id, abort.signal)
  return streamSSE(c, async (stream) => {
    stream.onAbort(() => abort.abort())
    const ended = async () => {
      const current = await findAgentSession(c.var.rpc.platform, {
        publicId: session.publicId,
        adminUserId: session.adminUserId,
      })
      const status = current?.status ?? "idle"
      return status === "running" ? null : { type: "done" as const, status }
    }
    // Subscribed before the re-read, so a loop ending in between still delivers its `done`.
    const done = await ended()
    if (done) {
      live.stop()
      await stream.writeSSE({ data: JSON.stringify(done) })
      return
    }
    const check = setInterval(async () => {
      const event = await ended().catch(() => null)
      if (event) publish(session.id, event)
    }, CHECK_MS)
    try {
      for await (const event of live.events) await stream.writeSSE({ data: JSON.stringify(event) })
    } finally {
      clearInterval(check)
    }
  })
}
