import { Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useCallback, useMemo, useRef } from "react"
import { rpc } from "../../lib/api"
import { AppFrame } from "../storeApps/AppFrame"

type Call = { callId: string; name: string; status: string; input: string }
const LOOK_TOOL = "storeApps_drafts_look"

function asked(input: string): { id: string; press: string[] } | null {
  try {
    const { id, press } = JSON.parse(input) as { id?: unknown; press?: unknown }
    const names = Array.isArray(press) ? press.filter((name) => typeof name === "string") : []
    return typeof id === "string" ? { id, press: names } : null
  } catch {
    return null
  }
}

/** While the agent waits to see a draft's page, shows it here and reports what it shows. */
export function DraftLook({ calls }: { calls: readonly Call[] }) {
  const call = calls.find(({ name, status }) => name === LOOK_TOOL && status === "running")
  return call ? <Look key={call.callId} input={call.input} /> : null
}

function Look({ input }: { input: string }) {
  const wish = useMemo(() => asked(input), [input])
  const target = useMemo(() => ({ draft: wish?.id ?? "" }), [wish])
  const errors = useRef<string[]>([])
  const addError = useCallback((message: string) => {
    if (errors.current.length < 10) errors.current.push(message)
  }, [])
  const page = useQuery({
    ...rpc.admin.storeApps.page.queryOptions({ input: target }),
    enabled: wish !== null,
    gcTime: 0,
  })
  const revision = page.data?.revision
  const report = useCallback(
    (text: string) => {
      if (!wish || typeof revision !== "number") return
      const seen = { id: wish.id, revision, text, errors: errors.current }
      // a lost report only makes the agent say that it saw nothing
      void rpc.admin.storeApps.drafts.seen(seen).catch(() => undefined)
    },
    [wish, revision],
  )
  if (!wish || !page.data) return null
  return (
    <div className="flex h-96 shrink-0 flex-col gap-2">
      <Text size="small" className="text-muted-foreground">
        The agent is looking at the page it wrote
      </Text>
      <AppFrame
        page={page.data}
        target={target}
        title={page.data.name}
        onError={addError}
        look={wish.press}
        onSeen={report}
      />
    </div>
  )
}
