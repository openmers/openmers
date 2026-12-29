// oxlint-disable react-you-might-not-need-an-effect/no-event-handler -- the call arrives from the server
import { isAdminScreen } from "@openmers/contract/adminScreens"
import { useEffect, useRef } from "react"
import type { rpc } from "../../lib/api"
import { showAdminScreen } from "./adminScreen"

type View = Awaited<ReturnType<typeof rpc.admin.agent.sessions.get>>

const OPENS = "admin_open"

const pathOf = (input: string) => {
  try {
    const { path } = JSON.parse(input) as { path?: unknown }
    return typeof path === "string" && isAdminScreen(path) ? path : null
  } catch {
    return null
  }
}

/** Shows the page the agent opens beside the chat, once and while it works; an old chat opens nothing. */
export function useShowScreen(view: View | undefined) {
  const shown = useRef<{ session: string; calls: Set<string> }>(undefined)
  useEffect(() => {
    if (!view) return
    const { id, status } = view.session
    const opened = view.toolCalls.filter((call) => call.name === OPENS && call.status === "done")
    if (shown.current?.session !== id) {
      const asked = view.messages.findLast(({ role }) => role === "user")?.seq ?? 0
      const old = opened.filter((call) => status !== "running" || call.messageSeq <= asked)
      shown.current = { session: id, calls: new Set(old.map(({ callId }) => callId)) }
    }
    const { calls } = shown.current
    const fresh = opened.filter(({ callId }) => !calls.has(callId))
    for (const { callId } of fresh) calls.add(callId)
    const path = pathOf(fresh.at(-1)?.input ?? "")
    if (path) showAdminScreen(path)
  }, [view])
}
