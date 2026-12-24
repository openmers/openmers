// oxlint-disable react-you-might-not-need-an-effect/no-event-handler -- the end of a turn arrives from the server
import { useEffect, useRef } from "react"
import type { rpc } from "../../lib/api"
import { showAdminScreen } from "./adminScreen"

type View = Awaited<ReturnType<typeof rpc.admin.agent.sessions.get>>

const WRITES = "storeApps_drafts_files_write"

/** The app draft the agent wrote last since the admin's last message. */
export function writtenDraft({ messages, toolCalls }: Pick<View, "messages" | "toolCalls">) {
  const asked = messages.findLast(({ role }) => role === "user")?.seq ?? 0
  const call = toolCalls.findLast(
    ({ name, status, messageSeq }) => name === WRITES && status === "done" && messageSeq > asked,
  )
  if (!call) return null
  try {
    const { id } = JSON.parse(call.input) as { id?: unknown }
    return typeof id === "string" ? id : null
  } catch {
    return null
  }
}

/** When the agent is done with a draft, its review (with Apply) opens beside the chat. */
export function useShowDraft(view: View | undefined) {
  const working = useRef<string>(undefined)
  useEffect(() => {
    if (!view) return
    const { id, status } = view.session
    if (status === "running") {
      working.current = id
      return
    }
    const ended = working.current === id
    working.current = undefined
    const draft = ended && status === "idle" ? writtenDraft(view) : null
    if (draft) showAdminScreen(`/settings/apps/drafts/${encodeURIComponent(draft)}`)
  }, [view])
}
